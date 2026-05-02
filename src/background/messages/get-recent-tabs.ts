import type { PlasmoMessaging } from "@plasmohq/messaging";
import type { SearchResult } from "../../type";
import { wrapMessageHandler, logDebug, logError, formatError, logInfo } from "~utils/logger";

export type RequestBody = undefined;
export interface ResponseBody {
  results: SearchResult[];
  error?: string;
}

function isSpecialUrl(url: string | undefined): boolean {
  if (!url) return true;
  const lowerUrl = url.toLowerCase();
  return (
    lowerUrl.startsWith("chrome://") ||
    lowerUrl.startsWith("chrome-extension://") ||
    lowerUrl.startsWith("edge://") ||
    lowerUrl.startsWith("about:") ||
    lowerUrl.startsWith("data:") ||
    lowerUrl.startsWith("javascript:")
  );
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = wrapMessageHandler(async (_, res) => {
  logInfo(`[get-recent-tabs] Fetching recent tabs`);

  try {
    const allTabs = await chrome.tabs.query({
      currentWindow: true,
    });

    logDebug(`[get-recent-tabs] Found ${allTabs.length} total tabs`);

    const recentTabs = allTabs
      .filter((tab) => tab.id && tab.url && !isSpecialUrl(tab.url))
      .sort(
        (
          a: chrome.tabs.Tab & { lastAccessed?: number },
          b: chrome.tabs.Tab & { lastAccessed?: number },
        ) => (b.lastAccessed || 0) - (a.lastAccessed || 0),
      )
      .slice(0, 8)
      .map((tab) => ({
        id: tab.id?.toString() || "",
        title: tab.title || "",
        url: tab.url || "",
        favicon: tab.favIconUrl,
      }));

    logDebug(`[get-recent-tabs] Filtered to ${recentTabs.length} recent tabs`);

    const tabResults: SearchResult[] = recentTabs.map((tab) => ({
      type: "tab",
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favicon: tab.favicon,
      lastAccessed: Date.now(),
    }));

    logInfo(`[get-recent-tabs] Returning ${tabResults.length} recent tabs`);

    res.send({
      results: tabResults,
    });
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[get-recent-tabs] Request failed:`, errorStr);

    res.send({
      results: [],
      error: errorStr,
    });
  }
}, "get-recent-tabs");

export default handler;
