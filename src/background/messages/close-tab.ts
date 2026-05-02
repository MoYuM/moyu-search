import type { PlasmoMessaging } from "@plasmohq/messaging";
import { wrapMessageHandler, logDebug, logError, formatError } from "~utils/logger";

export interface RequestBody {
  tabId: number;
}

export interface ResponseBody {
  success: boolean;
  closedTabId?: number;
  error?: string;
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = wrapMessageHandler(async (req, res) => {
  const { tabId } = req.body;

  logDebug(`[close-tab] Closing tab: ${tabId}`);

  try {
    await chrome.tabs.remove(tabId);

    logDebug(`[close-tab] Tab ${tabId} closed successfully`);

    res.send({
      success: true,
      closedTabId: tabId,
    });
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[close-tab] Failed to close tab ${tabId}:`, errorStr);

    res.send({
      success: false,
      error: errorStr,
    });
  }
}, "close-tab");

export default handler;
