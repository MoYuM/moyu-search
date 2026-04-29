import type { PlasmoMessaging } from "@plasmohq/messaging";

export interface RequestBody {
  tabId: number;
}

export interface ResponseBody {
  success: boolean;
  closedTabId?: number;
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = async (req, res) => {
  const { tabId } = req.body;

  try {
    await chrome.tabs.remove(tabId);

    res.send({
      success: true,
      closedTabId: tabId,
    });
  } catch (error) {
    console.error(`Error closing tab ${tabId}:`, error);
    res.send({
      success: false,
    });
  }
};

export default handler;
