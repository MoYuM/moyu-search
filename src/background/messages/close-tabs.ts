import type { PlasmoMessaging } from "@plasmohq/messaging";

export interface RequestBody {
  tabIds: number[];
}

export interface ResponseBody {
  success: boolean;
  closedTabIds: number[];
  failedTabIds: number[];
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = async (req, res) => {
  const { tabIds } = req.body;
  const closedTabIds: number[] = [];
  const failedTabIds: number[] = [];

  try {
    for (const tabId of tabIds) {
      try {
        await chrome.tabs.remove(tabId);
        closedTabIds.push(tabId);
      } catch (error) {
        console.error(`Error closing tab ${tabId}:`, error);
        failedTabIds.push(tabId);
      }
    }

    res.send({
      success: failedTabIds.length === 0,
      closedTabIds,
      failedTabIds,
    });
  } catch (error) {
    console.error("Error closing tabs:", error);
    res.send({
      success: false,
      closedTabIds,
      failedTabIds,
    });
  }
};

export default handler;
