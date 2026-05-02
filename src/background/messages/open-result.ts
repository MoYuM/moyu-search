import type { PlasmoMessaging } from "@plasmohq/messaging";
import type { SearchResult } from "~type";
import { wrapMessageHandler, logDebug, logError, formatError, logInfo } from "~utils/logger";

export interface ResponseBody {
  success: boolean;
  error?: string;
  tabId?: number;
}

const handler: PlasmoMessaging.MessageHandler<
  SearchResult,
  ResponseBody
> = wrapMessageHandler(async (req, res) => {
  const { type, id, url, title } = req.body;

  logInfo(`[open-result] Opening result: type=${type}, id=${id}, title="${title}"`);

  try {
    let openedTabId: number | undefined;

    switch (type) {
      case "tab": {
        const tabId = Number.parseInt(id, 10);
        logDebug(`[open-result] Switching to tab: id=${tabId}`);

        if (Number.isNaN(tabId)) {
          throw new Error(`Invalid tab ID: ${id}`);
        }

        const updatedTab = await chrome.tabs.update(tabId, { active: true });
        openedTabId = updatedTab?.id;

        logDebug(`[open-result] Switched to tab: id=${tabId}`);
        break;
      }

      case "history":
      case "bookmark":
      case "search":
      case "bang-search": {
        logDebug(`[open-result] Opening new tab: url=${url}`);

        const newTab = await chrome.tabs.create({ url });
        openedTabId = newTab?.id;

        logDebug(`[open-result] New tab created: id=${openedTabId}`);
        break;
      }

      default:
        throw new Error(`Unknown result type: ${type}`);
    }

    logInfo(`[open-result] Result opened successfully: type=${type}, id=${id}`);

    res.send({
      success: true,
      tabId: openedTabId,
    });
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[open-result] Failed to open result: type=${type}, id=${id}`, errorStr);

    res.send({
      success: false,
      error: errorStr,
    });
  }
}, "open-result");

export default handler;
