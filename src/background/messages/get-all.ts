import type { PlasmoMessaging } from "@plasmohq/messaging";
import Fuse from "fuse.js";
import pinyin from "pinyin";
import { wrapMessageHandler, logDebug, logError, formatError, logInfo, logWarn } from "~utils/logger";

export interface RequestBody {
  forceRefresh?: boolean;
}

export interface SearchResult {
  type: "tab" | "history" | "bookmark";
  id: string;
  title: string;
  url: string;
  lastAccessed?: number;
  lastVisitTime?: number;
  dateAdded?: number;
  favicon?: string;
  faviconDataUrl?: string;
  titlePinyin?: string;
  titlePinyinInitials?: string;
}

type FuseIndexJSON = ReturnType<
  ReturnType<typeof Fuse.createIndex<SearchResult>>["toJSON"]
>;

export interface ResponseBody {
  results: SearchResult[];
  fuseIndex?: FuseIndexJSON;
  fromCache: boolean;
  error?: string;
}

interface CacheData {
  results: SearchResult[];
  fuseIndex: FuseIndexJSON;
  timestamp: number;
  tabsHash: string;
}

let cache: CacheData | null = null;
const CACHE_DURATION = 30 * 1000;
const CACHE_DURATION_TABS_ONLY = 5 * 1000;

function addPinyinSupport(items: SearchResult[]): SearchResult[] {
  logDebug(`[addPinyinSupport] Processing ${items.length} items`);

  const results = items.map((item) => {
    const title = item.title || "";
    if (!title) return item;

    try {
      const titlePinyin = pinyin(title, {
        style: pinyin.STYLE_NORMAL,
        heteronym: false,
      })
        .flat()
        .join("");

      const titlePinyinInitials = pinyin(title, {
        style: pinyin.STYLE_FIRST_LETTER,
        heteronym: false,
      })
        .flat()
        .join("");

      return {
        ...item,
        titlePinyin,
        titlePinyinInitials,
      };
    } catch (error) {
      logWarn(`[addPinyinSupport] Failed to process title: "${title}"`, formatError(error));
      return item;
    }
  });

  logDebug(`[addPinyinSupport] Completed processing ${results.length} items`);
  return results;
}

function formatTitle(title: string) {
  return title.replaceAll(/\p{Cf}/gu, "");
}

function formatBookmark(
  bookmarks: chrome.bookmarks.BookmarkTreeNode[],
): SearchResult[] {
  logDebug(`[formatBookmark] Processing ${bookmarks.length} bookmarks`);

  const results = bookmarks
    .filter((bookmark) => bookmark.url)
    .map((bookmark) => ({
      type: "bookmark" as const,
      id: bookmark.id,
      title: formatTitle(bookmark.title) || "",
      url: bookmark.url || "",
      dateAdded: bookmark.dateAdded,
    }));

  logDebug(`[formatBookmark] Formatted ${results.length} bookmark items`);
  return results;
}

function formatHistory(history: chrome.history.HistoryItem[]): SearchResult[] {
  logDebug(`[formatHistory] Processing ${history.length} history items`);

  const results = history.map((item) => ({
    type: "history" as const,
    id: item.id || "",
    title: formatTitle(item.title) || "",
    url: item.url || "",
    lastVisitTime: item.lastVisitTime,
  }));

  logDebug(`[formatHistory] Formatted ${results.length} history items`);
  return results;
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

function formatTab(allTabs: chrome.tabs.Tab[]): SearchResult[] {
  logDebug(`[formatTab] Processing ${allTabs.length} tabs`);

  const currentTabId = allTabs[0]?.id;
  const results = allTabs
    .filter((tab) => tab.id !== currentTabId && !isSpecialUrl(tab.url))
    .map((tab) => ({
      type: "tab" as const,
      id: tab.id?.toString() || "",
      title: formatTitle(tab.title) || "",
      url: tab.url || "",
      lastAccessed:
        (tab as chrome.tabs.Tab & { lastAccessed?: number }).lastAccessed ||
        Date.now(),
      favicon: tab.favIconUrl,
    }));

  logDebug(`[formatTab] Formatted ${results.length} tab items (excluded current tab and special URLs)`);
  return results;
}

async function getAllBookmarks(): Promise<chrome.bookmarks.BookmarkTreeNode[]> {
  logDebug(`[getAllBookmarks] Fetching all bookmarks`);

  try {
    const tree = await chrome.bookmarks.getTree();
    const bookmarks: chrome.bookmarks.BookmarkTreeNode[] = [];

    const traverse = (nodes: chrome.bookmarks.BookmarkTreeNode[]) => {
      for (const node of nodes) {
        if (node.url) {
          bookmarks.push(node);
        }
        if (node.children) {
          traverse(node.children);
        }
      }
    };

    traverse(tree);
    logDebug(`[getAllBookmarks] Found ${bookmarks.length} bookmarks`);
    return bookmarks;
  } catch (error) {
    logError(`[getAllBookmarks] Failed:`, formatError(error));
    throw error;
  }
}

async function getAllTabs(): Promise<chrome.tabs.Tab[]> {
  logDebug(`[getAllTabs] Fetching current window tabs`);

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    logDebug(`[getAllTabs] Found ${tabs.length} tabs`);
    return tabs;
  } catch (error) {
    logError(`[getAllTabs] Failed:`, formatError(error));
    throw error;
  }
}

async function getAllHistory(): Promise<chrome.history.HistoryItem[]> {
  logDebug(`[getAllHistory] Fetching history (max 1000 items)`);

  try {
    const history = await chrome.history.search({
      text: "",
      maxResults: 1000,
      startTime: 0,
    });
    logDebug(`[getAllHistory] Found ${history.length} history items`);
    return history;
  } catch (error) {
    logError(`[getAllHistory] Failed:`, formatError(error));
    throw error;
  }
}

function generateTabsHash(tabs: chrome.tabs.Tab[]): string {
  const hash = tabs
    .map((tab) => `${tab.id}-${tab.title}-${tab.url}`)
    .join("|")
    .slice(0, 100);

  logDebug(`[generateTabsHash] Generated hash for ${tabs.length} tabs`);
  return hash;
}

function isCacheValid(tabsHash: string, forceRefresh: boolean): boolean {
  if (forceRefresh || !cache) {
    logDebug(`[isCacheValid] Cache invalid: forceRefresh=${forceRefresh}, hasCache=${!!cache}`);
    return false;
  }

  const now = Date.now();
  const cacheAge = now - cache.timestamp;
  const isTimeValid = cacheAge < CACHE_DURATION;
  const isTabsValid = cache.tabsHash === tabsHash;
  const isShortTermValid = cacheAge < CACHE_DURATION_TABS_ONLY && isTabsValid;

  logDebug(`[isCacheValid] Cache check:`, {
    cacheAge: `${cacheAge}ms`,
    isTimeValid,
    isTabsValid,
    isShortTermValid,
  });

  return isTimeValid && (isTabsValid || isShortTermValid);
}

const handler: PlasmoMessaging.MessageHandler<
  RequestBody,
  ResponseBody
> = wrapMessageHandler(async (req, res) => {
  const { forceRefresh = false } = req.body;

  logInfo(`[get-all] Request received, forceRefresh=${forceRefresh}`);

  try {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const tabsHash = generateTabsHash(allTabs);

    if (isCacheValid(tabsHash, forceRefresh) && cache) {
      logInfo(`[get-all] Returning cached data (${cache.results.length} items)`);
      res.send({
        results: cache.results,
        fuseIndex: cache.fuseIndex,
        fromCache: true,
      });
      return;
    }

    logDebug(`[get-all] Fetching fresh data...`);

    const fetchStartTime = Date.now();
    const [currentTab, history, bookmarks] = await Promise.all([
      getAllTabs(),
      getAllHistory(),
      getAllBookmarks(),
    ]);
    const fetchDuration = Date.now() - fetchStartTime;

    logDebug(`[get-all] Data fetched in ${fetchDuration}ms:`, {
      tabs: currentTab.length,
      history: history.length,
      bookmarks: bookmarks.length,
    });

    const allResults = [
      ...formatTab(currentTab),
      ...formatHistory(history),
      ...formatBookmark(bookmarks),
    ];

    logDebug(`[get-all] Total results before pinyin: ${allResults.length}`);

    const pinyinStartTime = Date.now();
    const resultsWithPinyin = addPinyinSupport(allResults);
    const pinyinDuration = Date.now() - pinyinStartTime;
    logDebug(`[get-all] Pinyin processing took ${pinyinDuration}ms`);

    const fuseOptions = {
      includeScore: true,
      threshold: 0.3,
      keys: ["title", "url", "titlePinyin", "titlePinyinInitials"],
    };

    const indexStartTime = Date.now();
    const fuseIndex = Fuse.createIndex(fuseOptions.keys, resultsWithPinyin);
    const indexDuration = Date.now() - indexStartTime;
    logDebug(`[get-all] Fuse index created in ${indexDuration}ms`);

    cache = {
      results: resultsWithPinyin,
      fuseIndex: fuseIndex.toJSON(),
      timestamp: Date.now(),
      tabsHash,
    };

    logInfo(`[get-all] Request completed: ${resultsWithPinyin.length} items, total time: ${Date.now() - fetchStartTime}ms`);

    res.send({
      results: resultsWithPinyin,
      fuseIndex: fuseIndex.toJSON(),
      fromCache: false,
    });
  } catch (error) {
    const errorStr = formatError(error);
    logError(`[get-all] Request failed:`, errorStr);

    if (cache) {
      logWarn(`[get-all] Falling back to cached data`);
      res.send({
        results: cache.results,
        fuseIndex: cache.fuseIndex,
        fromCache: true,
      });
    } else {
      logError(`[get-all] No cache available, returning empty results`);
      res.send({
        results: [],
        fromCache: false,
        error: errorStr,
      });
    }
  }
}, "get-all");

export default handler;
