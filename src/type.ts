export interface SearchResult {
  type: "tab" | "history" | "bookmark" | "search" | "bang-search";
  id: string;
  title: string;
  url: string;
  lastAccessed?: number;
  lastVisitTime?: number;
  dateAdded?: number;
  favicon?: string;
  titlePinyin?: string;
  titlePinyinInitials?: string;
  bangMode?: BangShortcut;
  searchEngine?: SearchEngineConfig;
}

export interface BangShortcut {
  keyword: string;
  name: string;
  searchUrl: string;
}

// Bang 名称类型
export type BangName = "V2EX" | "Reddit" | "Wikipedia" | "ChatGPT" | "GitHub";
export type BangConfig = Record<BangName, string>;

export interface SearchEngineConfig {
  id: string;
  name: string;
  label: string;
  searchUrl: string;
  prefix?: string;
  icon?: string;
  isBuiltIn?: boolean;
}

export type SortType = "relevance" | "lastAccessed" | "openTime";

export interface TabGroup {
  domain: string;
  name: string;
  items: SearchResult[];
  isExpanded: boolean;
  favicon?: string;
}

export interface CloseTabRequest {
  tabIds: number[];
}

export interface HotkeyConflict {
  hotkey: string;
  conflictType: "extension" | "browser" | "system";
  description: string;
}
