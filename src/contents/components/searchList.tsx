import Bookmark from "react:/assets/bookmark.svg";
import Box from "react:/assets/box.svg";
import ChevronDown from "react:/assets/chevron-down.svg";
import ChevronRight from "react:/assets/chevron-right.svg";
import Clock from "react:/assets/clock.svg";
import Search from "react:/assets/search.svg";
import X from "react:/assets/x.svg";
import { useControllableValue } from "ahooks";
import { Checkbox, Modal, message } from "antd";
import clsx from "clsx";
import type { ComponentType, FC, SVGProps } from "react";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { SearchResult, TabGroup, SearchEngineConfig } from "~type";
import { useUserOptions } from "~store/options";
import { groupTabsByDomain, sortSearchResults } from "~utils/searchUtils";
import {
  safeSendToBackground,
  logDebug,
  logError,
  logInfo,
  formatError,
} from "~utils/logger";
import { t } from "~utils/i18n";
import FaviconImg from "./faviconImg";

export interface SearchListProps {
  list: SearchResult[];
  searchQuery: string;
  onItemClick: (item: SearchResult) => void;
  activeIndex: number;
  setActiveIndex: (active: number) => void;
  fuseScores?: Map<string, number>;
  searchEngineMode?: SearchEngineConfig | null;
  onSearchEngineModeChange?: (engine: SearchEngineConfig | null) => void;
}

export interface SearchListRef {
  resetActive: () => void;
}

const IconMap: Record<
  SearchResult["type"],
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  tab: Box,
  history: Clock,
  bookmark: Bookmark,
  search: Search,
  "bang-search": Search,
};

interface SearchListItemProps {
  item: SearchResult;
  index: number;
  isActive: boolean;
  isSelected: boolean;
  showCheckbox: boolean;
  onItemClick: (item: SearchResult) => void;
  onCloseTab?: (tabId: number) => void;
  onToggleSelect?: (item: SearchResult) => void;
}

const SearchListItem: FC<SearchListItemProps> = ({
  item,
  index,
  isActive,
  isSelected,
  showCheckbox,
  onItemClick,
  onCloseTab,
  onToggleSelect,
}) => {
  const itemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isActive && itemRef.current) {
      itemRef.current.scrollIntoView({
        block: "nearest",
        behavior: "instant",
      });
    }
  }, [isActive]);

  const handleCloseClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (item.type === "tab" && onCloseTab) {
      const tabId = Number.parseInt(item.id, 10);
      if (!Number.isNaN(tabId)) {
        onCloseTab(tabId);
      }
    }
  };

  const handleCheckboxChange = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleSelect?.(item);
  };

  const getResultIcon = (item: SearchResult) => {
    const Icon = IconMap[item.type];
    if (Icon) {
      return <Icon className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />;
    }
  };

  return (
    <div
      ref={itemRef}
      key={`${item.id}-${item.url}`}
      className={clsx(
        "flex items-center justify-between gap-2 px-3 py-2 rounded-2xl flex-none h-12 cursor-pointer transition-none group",
        {
          "bg-zinc-200 dark:bg-zinc-700": isActive,
        }
      )}
      onClick={() => onItemClick(item)}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {showCheckbox && item.type === "tab" && (
          <Checkbox
            checked={isSelected}
            onClick={handleCheckboxChange}
            className="flex-shrink-0"
          />
        )}
        <FaviconImg favicon={item.favicon} url={item.url} />
        <div className="truncate flex-1 text-base font-medium text-zinc-900 dark:text-zinc-100">
          {item.title}
        </div>
      </div>
      <div className="flex items-center gap-1 text-xs text-zinc-400 select-none">
        {getResultIcon(item)}
        {item.type === "tab" && (
          <button
            onClick={handleCloseClick}
            className="p-1 rounded-full opacity-0 group-hover:opacity-100 hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-opacity"
            title={t("closeTab")}
          >
            <X className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          </button>
        )}
      </div>
    </div>
  );
};

interface TabGroupHeaderProps {
  group: TabGroup;
  onToggleExpand: () => void;
  onSelectAll?: () => void;
  onDeselectAll?: () => void;
  allSelected?: boolean;
  someSelected?: boolean;
  showCheckbox?: boolean;
}

const TabGroupHeader: FC<TabGroupHeaderProps> = ({
  group,
  onToggleExpand,
  onSelectAll,
  onDeselectAll,
  allSelected,
  someSelected,
  showCheckbox,
}) => {
  const handleCheckboxChange = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allSelected) {
      onDeselectAll?.();
    } else {
      onSelectAll?.();
    }
  };

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 bg-zinc-100 dark:bg-zinc-800 rounded-xl cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
      onClick={onToggleExpand}
    >
      {showCheckbox && (
        <Checkbox
          checked={allSelected}
          indeterminate={someSelected && !allSelected}
          onClick={handleCheckboxChange}
          className="flex-shrink-0"
        />
      )}
      {group.isExpanded ? (
        <ChevronDown className="w-4 h-4 text-zinc-500 dark:text-zinc-400 flex-shrink-0" />
      ) : (
        <ChevronRight className="w-4 h-4 text-zinc-500 dark:text-zinc-400 flex-shrink-0" />
      )}
      <FaviconImg favicon={group.favicon} url={`https://${group.domain}`} />
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate">
        {group.name}
      </span>
      <span className="text-xs text-zinc-400 dark:text-zinc-500 flex-shrink-0">
        ({group.items.length})
      </span>
    </div>
  );
};

const SearchList: FC<SearchListProps> = (props) => {
  const {
    list,
    searchQuery,
    onItemClick,
    fuseScores,
    searchEngineMode,
    onSearchEngineModeChange,
  } = props;

  const [activeIndex, setActiveIndex] = useControllableValue(props, {
    defaultValue: 0,
    valuePropName: "activeIndex",
    trigger: "setActiveIndex",
  });

  const userOptions = useUserOptions();
  const [selectedTabIds, setSelectedTabIds] = useState<Set<string>>(new Set());
  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(new Set());
  const [batchCloseModalVisible, setBatchCloseModalVisible] = useState(false);

  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  const sortedList = useMemo(() => {
    return sortSearchResults(list, userOptions.sortType, fuseScores);
  }, [list, userOptions.sortType, fuseScores]);

  const { tabItems, otherItems } = useMemo(() => {
    const tabs: SearchResult[] = [];
    const others: SearchResult[] = [];

    for (const item of sortedList) {
      if (item.type === "tab") {
        tabs.push(item);
      } else {
        others.push(item);
      }
    }

    return { tabItems: tabs, otherItems: others };
  }, [sortedList]);

  const tabGroups = useMemo(() => {
    if (!userOptions.enableTabGrouping) {
      return [];
    }
    return groupTabsByDomain(tabItems, expandedDomains);
  }, [tabItems, userOptions.enableTabGrouping, expandedDomains]);

  const flatList = useMemo(() => {
    if (!userOptions.enableTabGrouping || tabGroups.length === 0) {
      return sortedList;
    }

    const items: SearchResult[] = [];
    for (const group of tabGroups) {
      if (group.isExpanded) {
        items.push(...group.items);
      }
    }
    items.push(...otherItems);
    return items;
  }, [sortedList, tabGroups, otherItems, userOptions.enableTabGrouping]);

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery, setActiveIndex]);

  const handleCloseTab = useCallback(async (tabId: number) => {
    logInfo(`[SearchList] Closing tab: id=${tabId}`);

    const result = await safeSendToBackground({
      name: "close-tab",
      body: { tabId },
      maxRetries: 2,
    });

    if (result.success) {
      logDebug(`[SearchList] Tab ${tabId} closed successfully`);
      message.success(t("closeTabSuccess"));
    } else {
      logError(`[SearchList] Failed to close tab ${tabId}:`, result.error);
      message.error(t("closeTabFailed"));
    }
  }, []);

  const handleToggleSelect = useCallback((item: SearchResult) => {
    setSelectedTabIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) {
        next.delete(item.id);
      } else {
        next.add(item.id);
      }
      return next;
    });
  }, []);

  const handleToggleGroupExpand = useCallback((group: TabGroup) => {
    setExpandedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(group.domain)) {
        next.delete(group.domain);
      } else {
        next.add(group.domain);
      }
      return next;
    });
  }, []);

  const handleSelectAllInGroup = useCallback((group: TabGroup) => {
    setSelectedTabIds((prev) => {
      const next = new Set(prev);
      for (const item of group.items) {
        next.add(item.id);
      }
      return next;
    });
  }, []);

  const handleDeselectAllInGroup = useCallback((group: TabGroup) => {
    setSelectedTabIds((prev) => {
      const next = new Set(prev);
      for (const item of group.items) {
        next.delete(item.id);
      }
      return next;
    });
  }, []);

  const handleBatchClose = useCallback(async () => {
    if (selectedTabIds.size === 0) {
      logWarn(`[SearchList] No tabs selected for batch close`);
      return;
    }

    const tabIds = Array.from(selectedTabIds)
      .map((id) => Number.parseInt(id, 10))
      .filter((id) => !Number.isNaN(id));

    if (tabIds.length === 0) {
      logWarn(`[SearchList] No valid tab IDs for batch close`);
      return;
    }

    logInfo(`[SearchList] Batch closing ${tabIds.length} tabs: ${tabIds.join(", ")}`);

    const result = await safeSendToBackground({
      name: "close-tabs",
      body: { tabIds },
      maxRetries: 2,
    });

    if (result.success && result.data) {
      const { closedTabIds, failedTabIds } = result.data as {
        closedTabIds: number[];
        failedTabIds: number[];
      };

      logInfo(`[SearchList] Batch close completed: closed=${closedTabIds.length}, failed=${failedTabIds.length}`);

      if (failedTabIds.length === 0) {
        message.success(t("batchCloseSuccess", { count: closedTabIds.length }));
      } else {
        message.warning(
          `已关闭 ${closedTabIds.length} 个标签页，${failedTabIds.length} 个关闭失败`
        );
      }

      setSelectedTabIds(new Set());
      setBatchCloseModalVisible(false);
    } else {
      logError(`[SearchList] Batch close failed:`, result.error);
      message.error(t("batchCloseFailed"));
    }
  }, [selectedTabIds]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + flatList.length) % flatList.length);
  }, [flatList.length, setActiveIndex]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % flatList.length);
  }, [flatList.length, setActiveIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePrev, handleNext]);

  const renderBatchCloseButton = () => {
    if (!userOptions.enableBatchClose || selectedTabIds.size === 0) {
      return null;
    }

    return (
      <div className="sticky bottom-0 left-0 right-0 p-2 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-700 rounded-b-xl">
        <button
          onClick={() => setBatchCloseModalVisible(true)}
          className="w-full py-2 px-4 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-medium transition-colors"
        >
          {t("closeSelectedTabs", { count: selectedTabIds.size })}
        </button>
      </div>
    );
  };

  const renderSearchEngineMode = () => {
    if (!searchEngineMode) return null;

    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-cyan-50 dark:bg-cyan-900/20 rounded-xl mb-2">
        <FaviconImg favicon={searchEngineMode.icon} url={searchEngineMode.searchUrl} />
        <span className="text-sm font-medium text-cyan-700 dark:text-cyan-300">
          {searchEngineMode.label}
        </span>
        <span className="text-xs text-cyan-500 dark:text-cyan-400">
          ({t("searchEngineModeActive")})
        </span>
        <button
          onClick={() => onSearchEngineModeChange?.(null)}
          className="ml-auto p-1 hover:bg-cyan-100 dark:hover:bg-cyan-800/30 rounded-full transition-colors"
        >
          <X className="w-4 h-4 text-cyan-500" />
        </button>
      </div>
    );
  };

  return (
    <div className="flex flex-col mt-2 overflow-y-auto rounded-xl h-96 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {renderSearchEngineMode()}

      {userOptions.enableTabGrouping && tabGroups.length > 0 ? (
        <>
          {tabGroups.map((group, groupIndex) => {
            const allSelected = group.items.every((item) =>
              selectedTabIds.has(item.id)
            );
            const someSelected = group.items.some((item) =>
              selectedTabIds.has(item.id)
            );

            return (
              <div key={group.domain} className="mb-1">
                <TabGroupHeader
                  group={group}
                  onToggleExpand={() => handleToggleGroupExpand(group)}
                  onSelectAll={() => handleSelectAllInGroup(group)}
                  onDeselectAll={() => handleDeselectAllInGroup(group)}
                  allSelected={allSelected}
                  someSelected={someSelected}
                  showCheckbox={userOptions.enableBatchClose}
                />
                {group.isExpanded &&
                  group.items.map((item, itemIndex) => {
                    const globalIndex = flatList.findIndex(
                      (i) => i.id === item.id
                    );
                    return (
                      <SearchListItem
                        key={item.id}
                        item={item}
                        index={globalIndex}
                        isActive={globalIndex === activeIndex}
                        isSelected={selectedTabIds.has(item.id)}
                        showCheckbox={userOptions.enableBatchClose}
                        onItemClick={onItemClick}
                        onCloseTab={handleCloseTab}
                        onToggleSelect={handleToggleSelect}
                      />
                    );
                  })}
              </div>
            );
          })}

          {otherItems.length > 0 && (
            <div className="mt-2">
              {otherItems.map((item, index) => {
                const globalIndex = flatList.findIndex((i) => i.id === item.id);
                return (
                  <SearchListItem
                    key={item.id}
                    item={item}
                    index={globalIndex}
                    isActive={globalIndex === activeIndex}
                    isSelected={false}
                    showCheckbox={false}
                    onItemClick={onItemClick}
                  />
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {flatList.map((item, index) => (
            <SearchListItem
              key={`${item.id}-${item.url}`}
              item={item}
              index={index}
              isActive={index === activeIndex}
              isSelected={selectedTabIds.has(item.id)}
              showCheckbox={userOptions.enableBatchClose && item.type === "tab"}
              onItemClick={onItemClick}
              onCloseTab={handleCloseTab}
              onToggleSelect={handleToggleSelect}
            />
          ))}
        </>
      )}

      {renderBatchCloseButton()}

      <Modal
        title={t("confirmBatchClose")}
        open={batchCloseModalVisible}
        onOk={handleBatchClose}
        onCancel={() => setBatchCloseModalVisible(false)}
        okText={t("confirm")}
        cancelText={t("cancel")}
        okButtonProps={{ danger: true }}
      >
        <p>
          {t("confirmBatchCloseMessage", { count: selectedTabIds.size })}
        </p>
      </Modal>
    </div>
  );
};

export default SearchList;
