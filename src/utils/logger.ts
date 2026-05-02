import { sendToBackground } from "@plasmohq/messaging";

export const LOG_PREFIX = "[Moyu-Search]";

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

let currentLogLevel = LogLevel.INFO;

export function setLogLevel(level: LogLevel) {
  currentLogLevel = level;
}

function getTimestamp(): string {
  return new Date().toISOString();
}

export function logDebug(...args: unknown[]) {
  if (currentLogLevel <= LogLevel.DEBUG) {
    console.log(`${LOG_PREFIX} [DEBUG] [${getTimestamp()}]`, ...args);
  }
}

export function logInfo(...args: unknown[]) {
  if (currentLogLevel <= LogLevel.INFO) {
    console.log(`${LOG_PREFIX} [INFO] [${getTimestamp()}]`, ...args);
  }
}

export function logWarn(...args: unknown[]) {
  if (currentLogLevel <= LogLevel.WARN) {
    console.warn(`${LOG_PREFIX} [WARN] [${getTimestamp()}]`, ...args);
  }
}

export function logError(...args: unknown[]) {
  if (currentLogLevel <= LogLevel.ERROR) {
    console.error(`${LOG_PREFIX} [ERROR] [${getTimestamp()}]`, ...args);
  }
}

export function formatError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}\n${error.stack || "No stack trace available"}`;
  }
  return String(error);
}

export interface MessageOptions {
  name: string;
  body?: unknown;
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
}

export interface MessageResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorDetails?: {
    name: string;
    message: string;
    stack?: string;
  };
  retryCount?: number;
}

function checkRuntimeLastError(): string | null {
  if (chrome.runtime.lastError) {
    return chrome.runtime.lastError.message || "Unknown runtime error";
  }
  return null;
}

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function safeSendToBackground<T = unknown>(
  options: MessageOptions
): Promise<MessageResult<T>> {
  const { name, body, maxRetries = 1, retryDelay = 300, timeout = 3000 } = options;

  logDebug(`[safeSendToBackground] Starting message: ${name}`, {
    hasBody: !!body,
    maxRetries,
    timeout: `${timeout}ms`,
  });

  let lastError: unknown;
  let retryCount = 0;

  while (retryCount <= maxRetries) {
    try {
      const startTime = Date.now();

      const timeoutPromise = new Promise<never>((_, reject) => {
        const timeoutId = setTimeout(() => {
          clearTimeout(timeoutId);
          reject(new Error(`Message timeout after ${timeout}ms`));
        }, timeout);
      });

      const messagePromise = (async () => {
        logDebug(`[safeSendToBackground] Sending message: ${name}, attempt ${retryCount + 1}`);
        const result = await sendToBackground({
          name,
          body,
        });

        const runtimeError = checkRuntimeLastError();
        if (runtimeError) {
          logWarn(`[safeSendToBackground] Runtime error for message ${name}: ${runtimeError}`);
          throw new Error(runtimeError);
        }

        return result;
      })();

      const result = (await Promise.race([
        messagePromise,
        timeoutPromise,
      ])) as T;

      const duration = Date.now() - startTime;
      logDebug(`[safeSendToBackground] Message ${name} succeeded in ${duration}ms`, {
        retryCount,
      });

      return {
        success: true,
        data: result,
        retryCount,
      };
    } catch (error) {
      lastError = error;
      const errorStr = formatError(error);

      logWarn(
        `[safeSendToBackground] Message ${name} failed (attempt ${retryCount + 1}/${maxRetries + 1}):`,
        errorStr
      );

      if (retryCount < maxRetries) {
        const delayMs = retryDelay * (retryCount + 1);
        logDebug(`[safeSendToBackground] Retrying message ${name} in ${delayMs}ms...`);
        await delay(delayMs);
        retryCount++;
      } else {
        break;
      }
    }
  }

  const finalError = formatError(lastError);
  logError(`[safeSendToBackground] Message ${name} failed after ${maxRetries + 1} attempts:`, finalError);

  return {
    success: false,
    error: finalError,
    errorDetails: lastError instanceof Error
      ? {
          name: lastError.name,
          message: lastError.message,
          stack: lastError.stack,
        }
      : undefined,
    retryCount,
  };
}

export function wrapMessageHandler<Req, Res>(
  handler: (req: Req, res: { send: (data: Res) => void }) => Promise<void>,
  handlerName: string
) {
  return async (req: Req, res: { send: (data: Res) => void }) => {
    const startTime = Date.now();
    logDebug(`[${handlerName}] Message handler started`);

    try {
      await handler(req, res);

      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        logWarn(`[${handlerName}] Runtime error after response: ${runtimeError}`);
      }

      const duration = Date.now() - startTime;
      logInfo(`[${handlerName}] Message handler completed in ${duration}ms`);
    } catch (error) {
      const errorStr = formatError(error);
      logError(`[${handlerName}] Error handling message:`, errorStr);

      try {
        const errorResponse = {
          success: false,
          error: errorStr,
        } as unknown as Res;

        res.send(errorResponse);
        logDebug(`[${handlerName}] Error response sent`);
      } catch (sendError) {
        logError(`[${handlerName}] Failed to send error response:`, formatError(sendError));
      }
    }
  };
}

export async function safeChromeTabsQuery(
  queryInfo: chrome.tabs.QueryInfo
): Promise<chrome.tabs.Tab[]> {
  logDebug(`[safeChromeTabsQuery] Querying tabs`, queryInfo);

  return new Promise((resolve, reject) => {
    chrome.tabs.query(queryInfo, (tabs) => {
      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        const error = new Error(`Chrome tabs.query error: ${runtimeError}`);
        logError(`[safeChromeTabsQuery]`, formatError(error));
        reject(error);
        return;
      }

      const filteredTabs = (tabs || []).filter((tab) => {
        if (!tab.url) return false;
        const url = tab.url.toLowerCase();
        return !(
          url.startsWith("chrome://") ||
          url.startsWith("chrome-extension://") ||
          url.startsWith("edge://") ||
          url.startsWith("about:")
        );
      });

      logDebug(`[safeChromeTabsQuery] Found ${filteredTabs.length} tabs (filtered from ${tabs?.length || 0})`);
      resolve(filteredTabs);
    });
  });
}

export async function safeChromeTabsUpdate(
  tabId: number,
  updateProperties: chrome.tabs.UpdateProperties
): Promise<chrome.tabs.Tab | undefined> {
  logDebug(`[safeChromeTabsUpdate] Updating tab ${tabId}`, updateProperties);

  return new Promise((resolve, reject) => {
    chrome.tabs.update(tabId, updateProperties, (tab) => {
      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        const error = new Error(`Chrome tabs.update error: ${runtimeError}`);
        logError(`[safeChromeTabsUpdate]`, formatError(error));
        reject(error);
        return;
      }
      logDebug(`[safeChromeTabsUpdate] Tab ${tabId} updated successfully`);
      resolve(tab);
    });
  });
}

export async function safeChromeTabsCreate(
  createProperties: chrome.tabs.CreateProperties
): Promise<chrome.tabs.Tab | undefined> {
  logDebug(`[safeChromeTabsCreate] Creating tab`, createProperties);

  return new Promise((resolve, reject) => {
    chrome.tabs.create(createProperties, (tab) => {
      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        const error = new Error(`Chrome tabs.create error: ${runtimeError}`);
        logError(`[safeChromeTabsCreate]`, formatError(error));
        reject(error);
        return;
      }
      logDebug(`[safeChromeTabsCreate] Tab created: id=${tab?.id}`);
      resolve(tab);
    });
  });
}

export async function safeChromeTabsRemove(tabId: number | number[]): Promise<void> {
  const tabIds = Array.isArray(tabId) ? tabId : [tabId];
  logDebug(`[safeChromeTabsRemove] Removing tabs: ${tabIds.join(", ")}`);

  return new Promise((resolve, reject) => {
    chrome.tabs.remove(tabId, () => {
      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        const error = new Error(`Chrome tabs.remove error: ${runtimeError}`);
        logError(`[safeChromeTabsRemove]`, formatError(error));
        reject(error);
        return;
      }
      logDebug(`[safeChromeTabsRemove] Tabs removed successfully`);
      resolve();
    });
  });
}

export async function safeChromeTabsSendMessage(
  tabId: number,
  message: unknown,
  options?: chrome.tabs.MessageSendOptions
): Promise<unknown> {
  logDebug(`[safeChromeTabsSendMessage] Sending message to tab ${tabId}`);

  return new Promise((resolve) => {
    const callback = (response: unknown) => {
      const runtimeError = checkRuntimeLastError();
      if (runtimeError) {
        logWarn(
          `[safeChromeTabsSendMessage] Runtime error (may be normal if no listener): ${runtimeError}`
        );
      }
      resolve(response);
    };

    try {
      if (options) {
        chrome.tabs.sendMessage(tabId, message, options, callback);
      } else {
        chrome.tabs.sendMessage(tabId, message, callback);
      }
    } catch (error) {
      logWarn(`[safeChromeTabsSendMessage] Error sending message:`, formatError(error));
      resolve(undefined);
    }
  });
}
