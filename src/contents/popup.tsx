/** biome-ignore-all lint/a11y/useKeyWithClickEvents: 需要阻止事件冒泡 */
import cssText from "data-text:~style.css";
import { useDocumentVisibility } from "ahooks";
import type { IFuseOptions } from "fuse.js";
import Fuse from "fuse.js";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useSearchEngine } from "~hooks/useSearchEngine";
import { useTheme } from "~hooks/useTheme";
import { DEFAULT_OPTIONS, useUserOptions } from "~store/options";
import type { BangShortcut, SearchResult, SearchEngineConfig } from "~type";
import { generateSearchUrl } from "~utils/searchUtils";
import {
  safeSendToBackground,
  logDebug,
  logError,
  logInfo,
  logWarn,
  formatError,
} from "~utils/logger";
import { Key } from "../key";
import SearchInput from "./components/searchInput";
import SearchList from "./components/searchList";

const { ArrowUp, ArrowDown, Enter, Escape, Shift, Control } = Key;

export function getStyle() {
  const style = document.createElement("style");
  style.textContent = cssText;
  style.setAttribute("data-moyu-search-style", "true");
  return style;
}

const fuseOptions: IFuseOptions<SearchResult> = {
  includeScore: true,
  useExtendedSearch: true,
  threshold: 0.3,
  keys: ["title", "url", "titlePinyin", "titlePinyinInitials"],
};

function getBangSearchUrl(bang: BangShortcut, query: string): string {
  return bang.searchUrl.replace("{query}", encodeURIComponent(query));
}

function Popup() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<SearchResult[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [bangMode, setBangMode] = useState<BangShortcut | null>(null);
  const [searchEngineMode, setSearchEngineMode] = useState<SearchEngineConfig | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [fuseScores, setFuseScores] = useState<Map<string, number>>(new Map());

  const inputRef = useRef<HTMLInputElement>(null);
  const isMoved = useRef(false);
  const fuseRef = useRef<Fuse<SearchResult> | null>(null);

  const { getSearchItem, getSearchUrl } = useSearchEngine();
  const [theme] = useTheme();
  const userOptions = useUserOptions();
  const documentVisibility = useDocumentVisibility();

  useEffect(() => {
    if (open) {
      logInfo(`[Popup] Search popup opened`);
      inputRef.current?.focus();
    } else {
      logDebug(`[Popup] Search popup closed`);
    }
  }, [open]);

  const handleSearch = useCallback(
    (keyword: string) => {
      if (!keyword) return;
      if (!fuseRef.current) {
        logWarn(`[Popup] Fuse instance not initialized, cannot search`);
        return;
      }

      logDebug(`[Popup] Searching for keyword: "${keyword}"`);

      const searchStartTime = Date.now();
      const searchResults = fuseRef.current.search(keyword);
      const searchDuration = Date.now() - searchStartTime;

      logDebug(`[Popup] Search completed in ${searchDuration}ms, found ${searchResults.length} results`);

      const seenTitle = new Set<string>();
      const tabs: SearchResult[] = [];
      const others: SearchResult[] = [];
      const scores = new Map<string, number>();

      for (const { item, score } of searchResults) {
        const title = item.title || item.url;
        if (!seenTitle.has(title)) {
          seenTitle.add(title);
          scores.set(item.id, score || 1);
          if (item.type === "tab") {
            tabs.push(item);
          } else {
            others.push(item);
          }
        }
      }

      setFuseScores(scores);

      let newList = [...tabs, ...others];

      if (bangMode && keyword.trim()) {
        logDebug(`[Popup] Adding bang search item for: ${bangMode.name}`);
        const bangSearchItem: SearchResult = {
          type: "bang-search",
          id: `bang-search-${bangMode.keyword}`,
          title: `使用 ${bangMode.name} 进行搜索`,
          url: getBangSearchUrl(bangMode, keyword),
          bangMode,
        };
        newList = [bangSearchItem, ...newList];
      }

      if (searchEngineMode && keyword.trim()) {
        logDebug(`[Popup] Adding search engine item for: ${searchEngineMode.label}`);
        const engineSearchItem: SearchResult = {
          type: "search",
          id: `engine-search-${searchEngineMode.id}`,
          title: `在 ${searchEngineMode.label} 中搜索 "${keyword}"`,
          url: generateSearchUrl(searchEngineMode.searchUrl, keyword),
          searchEngine: searchEngineMode,
        };
        newList = [engineSearchItem, ...newList];
      }

      if (newList.length === 0 && keyword.trim()) {
        logDebug(`[Popup] No results found, adding default search item`);
        const searchItem = getSearchItem(keyword);
        newList.push(searchItem);
      }

      logDebug(`[Popup] Final list has ${newList.length} items`);
      setList(newList);
    },
    [bangMode, searchEngineMode, getSearchItem]
  );

  const handleDirectSearch = useCallback(
    async (searchUrl: string) => {
      logInfo(`[Popup] Direct search: ${searchUrl}`);

      const result = await safeSendToBackground({
        name: "new-tab",
        body: { url: searchUrl },
        maxRetries: 2,
      });

      if (!result.success) {
        logError(`[Popup] Failed to open new tab for direct search:`, result.error);
      } else {
        logDebug(`[Popup] Direct search tab opened: id=${result.data?.tabId}`);
      }

      handleClose();
    },
    []
  );

  const handleDirectSearchWithEngine = useCallback(async () => {
    let searchUrl: string;
    let engineName: string;

    if (bangMode) {
      searchUrl = getBangSearchUrl(bangMode, searchQuery);
      engineName = bangMode.name;
    } else if (searchEngineMode) {
      searchUrl = generateSearchUrl(searchEngineMode.searchUrl, searchQuery);
      engineName = searchEngineMode.label;
    } else {
      searchUrl = getSearchUrl(searchQuery);
      engineName = "default";
    }

    logInfo(`[Popup] Direct search with engine: ${engineName}, query: "${searchQuery}"`);

    const result = await safeSendToBackground({
      name: "new-tab",
      body: { url: searchUrl },
      maxRetries: 2,
    });

    if (!result.success) {
      logError(`[Popup] Failed to open new tab:`, result.error);
    } else {
      logDebug(`[Popup] New tab opened: id=${result.data?.tabId}`);
    }

    handleClose();
  }, [bangMode, searchEngineMode, searchQuery, getSearchUrl]);

  const handlePrev = useCallback(() => {
    if (list.length === 0) return;
    const newIndex = (activeIndex - 1 + list.length) % list.length;
    logDebug(`[Popup] Navigating to previous item: ${newIndex}`);
    setActiveIndex(newIndex);
  }, [list.length, activeIndex]);

  const handleNext = useCallback(() => {
    if (list.length === 0) return;
    const newIndex = (activeIndex + 1) % list.length;
    logDebug(`[Popup] Navigating to next item: ${newIndex}`);
    setActiveIndex(newIndex);
  }, [list.length, activeIndex]);

  const loadRecentTabs = useCallback(async () => {
    logDebug(`[Popup] Loading recent tabs`);

    const result = await safeSendToBackground<{ results: SearchResult[] }>({
      name: "get-recent-tabs",
      maxRetries: 3,
    });

    if (result.success && result.data) {
      logDebug(`[Popup] Loaded ${result.data.results.length} recent tabs`);
      setList(result.data.results);
    } else {
      logError(`[Popup] Failed to load recent tabs:`, result.error);
      setList([]);
    }
  }, []);

  const handleOpen = useCallback(async () => {
    logInfo(`[Popup] Opening search popup`);
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    logDebug(`[Popup] Closing search popup`);
    setOpen(false);
    setSearchQuery("");
    setActiveIndex(0);
    setBangMode(null);
    setSearchEngineMode(null);
    setFuseScores(new Map());
    isMoved.current = false;
  }, []);

  const loadAllData = useCallback(async () => {
    logInfo(`[Popup] Loading all data`);

    const result = await safeSendToBackground<{
      results: SearchResult[];
      fuseIndex?: unknown;
      fromCache: boolean;
    }>({
      name: "get-all",
      body: { forceRefresh: false },
      maxRetries: 3,
    });

    if (result.success && result.data) {
      const { results, fuseIndex, fromCache } = result.data;

      logInfo(`[Popup] Loaded ${results.length} items (fromCache: ${fromCache})`);

      try {
        if (fuseIndex) {
          const parsedIndex = Fuse.parseIndex(fuseIndex);
          fuseRef.current = new Fuse<SearchResult>(
            results,
            fuseOptions,
            parsedIndex,
          );
          logDebug(`[Popup] Fuse index created from pre-computed data`);
        } else {
          fuseRef.current = new Fuse<SearchResult>(results, fuseOptions);
          logDebug(`[Popup] Fuse index created from scratch`);
        }
      } catch (error) {
        logError(`[Popup] Failed to create Fuse index:`, formatError(error));
        fuseRef.current = new Fuse<SearchResult>(results, fuseOptions);
      }
    } else {
      logError(`[Popup] Failed to load all data:`, result.error);
      logWarn(`[Popup] Falling back to recent tabs`);
      loadRecentTabs();
    }
  }, [loadRecentTabs]);

  const handleSearchQueryChange = useCallback(
    (value: string) => {
      logDebug(`[Popup] Search query changed: "${value}"`);
      setSearchQuery(value);
      if (value) {
        handleSearch(value);
      } else {
        loadRecentTabs();
      }
    },
    [handleSearch, loadRecentTabs]
  );

  const handleCtrlP = useCallback(() => {
    if (open) {
      logDebug(`[Popup] Ctrl+P pressed while open, navigating to next item`);
      isMoved.current = true;
      handleNext();
    } else {
      logInfo(`[Popup] Ctrl+P pressed, opening popup`);
      handleOpen();
    }
  }, [open, handleNext, handleOpen]);

  const handleKeyUp = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === Control && isMoved.current) {
        logDebug(`[Popup] Ctrl released after navigation, opening result`);
        handleOpenResult();
        isMoved.current = false;
      }
    },
    []
  );

  const handleOpenResult = useCallback(
    async (item?: SearchResult) => {
      const res = item || list[activeIndex];

      if (!res) {
        logWarn(`[Popup] No result to open`);
        return;
      }

      logInfo(`[Popup] Opening result: type=${res.type}, id=${res.id}, title="${res.title}"`);

      if (res.type === "bang-search" && res.bangMode) {
        logDebug(`[Popup] Bang search mode: ${res.bangMode.name}`);
        const searchUrl = getBangSearchUrl(res.bangMode, searchQuery);

        const result = await safeSendToBackground({
          name: "new-tab",
          body: { url: searchUrl },
          maxRetries: 2,
        });

        if (!result.success) {
          logError(`[Popup] Failed to open bang search tab:`, result.error);
        }
      } else if (res.type === "search" && res.searchEngine) {
        logDebug(`[Popup] Search engine mode: ${res.searchEngine.label}`);
        const result = await safeSendToBackground({
          name: "new-tab",
          body: { url: res.url },
          maxRetries: 2,
        });

        if (!result.success) {
          logError(`[Popup] Failed to open search engine tab:`, result.error);
        }
      } else {
        logDebug(`[Popup] Normal result: ${res.type}`);
        const result = await safeSendToBackground({
          name: "open-result",
          body: res,
          maxRetries: 2,
        });

        if (!result.success) {
          logError(`[Popup] Failed to open result:`, result.error);
        } else {
          logDebug(`[Popup] Result opened successfully: tabId=${result.data?.tabId}`);
        }
      }

      handleClose();
    },
    [list, activeIndex, searchQuery, handleClose]
  );

  useHotkeys(Escape, handleClose, {
    enabled: open,
    preventDefault: true,
    enableOnFormTags: true,
    description: "关闭搜索框",
  });

  useHotkeys(ArrowDown, handleNext, {
    enabled: open,
    preventDefault: true,
    enableOnFormTags: true,
    description: "选择下一个结果",
  });

  useHotkeys(ArrowUp, handlePrev, {
    enabled: open,
    preventDefault: true,
    enableOnFormTags: true,
    description: "选择上一个结果",
  });

  useHotkeys(Enter, () => handleOpenResult(), {
    enabled: open,
    preventDefault: true,
    enableOnFormTags: true,
    description: "打开选中结果",
  });

  useHotkeys(`${Shift}+${Enter}`, handleDirectSearchWithEngine, {
    enabled: open,
    preventDefault: true,
    enableOnFormTags: true,
    description: "直接使用搜索引擎搜索关键词",
  });

  useHotkeys(
    userOptions?.hotkey || DEFAULT_OPTIONS.hotkey,
    handleCtrlP,
    {
      document,
      enableOnFormTags: true,
      enableOnContentEditable: true,
      preventDefault: true,
      description:
        "打开搜索框继续按下则选择下一个，直到松开则打开结果，类似 vscode 的 cmd+p",
    },
    [open, list.length, userOptions?.hotkey],
  );

  useEffect(() => {
    if (documentVisibility === "visible") {
      logInfo(`[Popup] Document visible, loading data`);
      loadRecentTabs();
      loadAllData();
    } else {
      logDebug(`[Popup] Document hidden`);
    }
  }, [documentVisibility, loadRecentTabs, loadAllData]);

  return (
    <div
      className={`fixed left-0 top-0 w-screen h-screen z-[9999] ${theme}`}
      style={{ display: open ? "block" : "none" }}
      onClick={handleClose}
    >
      <div
        className={`
          absolute left-1/2 top-1/4 -translate-x-1/2 w-[700px] p-2 flex flex-col rounded-3xl shadow-2xl ${open ? "block" : "hidden"}
          bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700
        `}
        onClick={(e) => e.stopPropagation()}
      >
        <SearchInput
          ref={inputRef}
          value={searchQuery}
          bangMode={bangMode}
          searchEngineMode={searchEngineMode}
          onKeyUp={handleKeyUp}
          onBangModeChange={setBangMode}
          onSearchEngineModeChange={setSearchEngineMode}
          onDirectSearch={handleDirectSearch}
          onChange={handleSearchQueryChange}
        />
        <SearchList
          list={list}
          searchQuery={searchQuery}
          activeIndex={activeIndex}
          setActiveIndex={setActiveIndex}
          fuseScores={fuseScores}
          searchEngineMode={searchEngineMode}
          onSearchEngineModeChange={setSearchEngineMode}
          onItemClick={handleOpenResult}
        />
      </div>
    </div>
  );
}

export default Popup;
