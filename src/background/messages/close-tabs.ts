import type { PlasmoMessaging } from "@plasmohq/messaging";
import { wrapMessageHandler, logDebug, logError, formatError } from "~utils/logger";

export interface RequestBody {
  tabIds: number[];
}

export interface ResponseBody {
  success: boolean;
  closedTabIds: number[];
  failedTabIds: number[];
  error?: string;
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = wrapMessageHandler(async (req, res) => {
  const { tabIds } = req.body;
  const closedTabIds: number[] = [];
  const failedTabIds: number[] = [];

  logDebug(`[close-tabs] Closing tabs: ${tabIds.join(", ")}`);

  try {
    for (const tabId of tabIds) {
      try {
        logDebug(`[close-tabs] Closing tab: ${tabId}`);
        await chrome.tabs.remove(tabId);
        closedTabIds.push(tabId);
        logDebug(`[close-tabs] Tab ${tabId} closed successfully`);
      } catch (error) {
        const errorStr = formatError(error);
        logError(`[close-tabs] Failed to close tab ${tabId}:`, errorStr);
        failedTabIds.push(tabId);
      }
    }

    logDebug(`[close-tabs] Completed: closed ${closedTabIds.length}, failed ${failedTabIds.length}`);

    res.send({
      success: failedTabIds.length === 0,
      closedTabIds,
      failedTabIds,
    });
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[close-tabs] Unexpected error:`, errorStr);

    res.send({
      success: false,
      closedTabIds,
      failedTabIds,
      error: errorStr,
    });
  }
}, "close-tabs");

export default handler;
