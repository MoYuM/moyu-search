import type { PlasmoMessaging } from "@plasmohq/messaging";
import { wrapMessageHandler, logDebug, logError, formatError, logInfo } from "~utils/logger";

export interface RequestBody {
  url: string;
}

export interface ResponseBody {
  success: boolean;
  error?: string;
  tabId?: number;
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = wrapMessageHandler(async (req, res) => {
  const { url } = req.body;

  logInfo(`[new-tab] Opening new tab with URL: ${url}`);

  try {
    const tab = await chrome.tabs.create({ url });

    logDebug(`[new-tab] New tab created: id=${tab?.id}`);

    res.send({
      success: true,
      tabId: tab?.id,
    });

    logInfo(`[new-tab] Tab opened successfully: ${url}`);
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[new-tab] Failed to open new tab for URL "${url}":`, errorStr);

    res.send({
      success: false,
      error: errorStr,
    });
  }
}, "new-tab");

export default handler;
