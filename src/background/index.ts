import {
  logDebug,
  logError,
  logInfo,
  logWarn,
  formatError,
} from "~utils/logger";

let isConnectionActive = false;

chrome.runtime.onInstalled.addListener((details) => {
  logInfo(`[Background] Extension ${details.reason}: ${details.previousVersion || "new install"}`);

  if (details.reason === "update") {
    logInfo(`[Background] Extension updated, cleaning up old content scripts...`);
    cleanupOldContentScripts();
  }
});

chrome.runtime.onStartup.addListener(() => {
  logInfo(`[Background] Extension starting up`);
});

async function cleanupOldContentScripts() {
  try {
    logDebug(`[Background] Starting cleanup of old content scripts`);

    const tabs = await chrome.tabs.query({});
    logDebug(`[Background] Found ${tabs.length} tabs to check`);

    const cleanupPromises = tabs.map((tab) => {
      if (tab.id) {
        logDebug(`[Background] Sending cleanup message to tab ${tab.id}`);
        return chrome.tabs
          .sendMessage(tab.id, {
            type: "CLEANUP_OLD_CONTENT_SCRIPT",
          })
          .then((response) => {
            logDebug(`[Background] Tab ${tab.id} responded to cleanup:`, response);
          })
          .catch((error) => {
            logWarn(
              `[Background] Failed to send cleanup message to tab ${tab.id} (may be expected):`,
              error?.message || String(error)
            );
          });
      }
      return Promise.resolve();
    });

    await Promise.allSettled(cleanupPromises);
    logInfo(`[Background] Old content scripts cleanup completed`);
  } catch (error) {
    logError(`[Background] Error cleaning up old content scripts:`, formatError(error));
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  logDebug(`[Background] Received message:`, { type: message.type, senderTab: sender.tab?.id });

  if (message.type === "REINJECT_CONTENT_SCRIPT" && sender.tab?.id) {
    logInfo(`[Background] Reinject request received for tab ${sender.tab.id}`);
    reinjectContentScript(sender.tab.id);
    sendResponse({ success: true });
  }

  return true;
});

async function reinjectContentScript(tabId: number) {
  logInfo(`[Background] Requesting content script reinjection for tab ${tabId}`);

  try {
    await chrome.tabs
      .sendMessage(tabId, {
        type: "REINJECT_CONTENT_SCRIPT",
      })
      .then((response) => {
        logDebug(`[Background] Tab ${tabId} responded to reinject request:`, response);
      })
      .catch((error) => {
        logWarn(
          `[Background] Failed to send reinject message to tab ${tabId} (may be expected):`,
          error?.message || String(error)
        );
      });

    logInfo(`[Background] Content script reinjection requested for tab ${tabId}`);
  } catch (error) {
    logError(
      `[Background] Error requesting content script reinjection for tab ${tabId}:`,
      formatError(error)
    );
  }
}

function setupErrorHandling() {
  logInfo(`[Background] Setting up error handling for Service Worker`);

  self.addEventListener("unhandledrejection", (event: any) => {
    logError(
      `[Background] Unhandled promise rejection in Service Worker:`,
      formatError(event.reason)
    );
  });

  self.addEventListener("error", (event: any) => {
    logError(
      `[Background] Unhandled error in Service Worker:`,
      `${event.message} at ${event.filename}:${event.lineno}:${event.colno}`
    );
  });
}

function initialize() {
  logInfo(`[Background] Initializing background service worker`);

  setupErrorHandling();

  logInfo(`[Background] Background service worker initialized successfully`);
}

initialize();
