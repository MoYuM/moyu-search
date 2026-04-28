import type { SearchEngineConfig, SortType } from "~type";
import { t } from "~utils/i18n";

export enum MESSAGE_ENUM {
  /**
   * 打开弹窗
   */
  OPEN_POPUP = "OPEN_POPUP",
  /**
   * 关闭标签页
   */
  CLOSE_TAB = "CLOSE_TAB",
  /**
   * 批量关闭标签页
   */
  CLOSE_TABS = "CLOSE_TABS",
}

// 快捷键常量
export const KEYS = {
  // 导航键
  ARROW_UP: "ArrowUp",
  ARROW_DOWN: "ArrowDown",
  ARROW_LEFT: "ArrowLeft",
  ARROW_RIGHT: "ArrowRight",

  // 功能键
  ENTER: "Enter",
  ESCAPE: "Escape",
  SPACE: " ",
  TAB: "Tab",

  // 组合键
  CTRL_P: "ctrl+p",
  CTRL_N: "ctrl+n",
  CTRL_F: "ctrl+f",
  CTRL_S: "ctrl+s",
  CTRL_A: "ctrl+a",
  CTRL_Z: "ctrl+z",

  // 其他
  BACKSPACE: "Backspace",
  DELETE: "Delete",
  HOME: "Home",
  END: "End",
  PAGE_UP: "PageUp",
  PAGE_DOWN: "PageDown",
} as const;

// 类型定义
export type KeyType = (typeof KEYS)[keyof typeof KEYS];

/**
 * 禁止冒泡的键
 */
export const NORMAL_KEYS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z",
];

/**
 * 内置搜索引擎配置
 */
export const BUILT_IN_SEARCH_ENGINES: SearchEngineConfig[] = [
  {
    id: "google",
    name: "google",
    label: "Google",
    searchUrl: "https://www.google.com/search?q={query}",
    prefix: "g",
    isBuiltIn: true,
  },
  {
    id: "bing",
    name: "bing",
    label: "Bing",
    searchUrl: "https://www.bing.com/search?q={query}",
    prefix: "b",
    isBuiltIn: true,
  },
  {
    id: "baidu",
    name: "baidu",
    label: "Baidu",
    searchUrl: "https://www.baidu.com/s?wd={query}",
    prefix: "bd",
    isBuiltIn: true,
  },
];

/**
 * 搜索引擎选项
 */
export const SEARCH_ENGINE_OPTIONS = BUILT_IN_SEARCH_ENGINES.map((engine) => ({
  label: engine.label,
  value: engine.id,
}));

/**
 * 外观选项
 */
export const APPEARANCE_OPTIONS = [
  { label: t("configAppearanceSystem"), value: "system" },
  { label: t("configAppearanceLight"), value: "light" },
  { label: t("configAppearanceDark"), value: "dark" },
];

/**
 * 排序选项
 */
export const SORT_OPTIONS: { label: string; value: SortType }[] = [
  { label: t("sortByRelevance"), value: "relevance" },
  { label: t("sortByLastAccessed"), value: "lastAccessed" },
  { label: t("sortByOpenTime"), value: "openTime" },
];

/**
 * 已知的浏览器/系统快捷键冲突列表（用于检测）
 */
export const COMMON_CONFLICT_HOTKEYS = [
  { hotkey: "ctrl+t", description: "浏览器：新建标签页", type: "browser" as const },
  { hotkey: "ctrl+w", description: "浏览器：关闭当前标签页", type: "browser" as const },
  { hotkey: "ctrl+shift+t", description: "浏览器：恢复最近关闭的标签页", type: "browser" as const },
  { hotkey: "ctrl+r", description: "浏览器：刷新页面", type: "browser" as const },
  { hotkey: "ctrl+f5", description: "浏览器：强制刷新", type: "browser" as const },
  { hotkey: "ctrl+shift+r", description: "浏览器：强制刷新", type: "browser" as const },
  { hotkey: "ctrl+l", description: "浏览器：聚焦地址栏", type: "browser" as const },
  { hotkey: "ctrl+d", description: "浏览器：添加书签", type: "browser" as const },
  { hotkey: "ctrl+shift+b", description: "浏览器：显示/隐藏书签栏", type: "browser" as const },
  { hotkey: "ctrl+h", description: "浏览器：历史记录", type: "browser" as const },
  { hotkey: "ctrl+j", description: "浏览器：下载记录", type: "browser" as const },
  { hotkey: "ctrl+shift+delete", description: "浏览器：清除浏览数据", type: "browser" as const },
  { hotkey: "ctrl+shift+i", description: "浏览器：开发者工具", type: "browser" as const },
  { hotkey: "f12", description: "浏览器：开发者工具", type: "browser" as const },
  { hotkey: "ctrl+u", description: "浏览器：查看源代码", type: "browser" as const },
  { hotkey: "ctrl+c", description: "系统：复制", type: "system" as const },
  { hotkey: "ctrl+v", description: "系统：粘贴", type: "system" as const },
  { hotkey: "ctrl+x", description: "系统：剪切", type: "system" as const },
  { hotkey: "ctrl+a", description: "系统：全选", type: "system" as const },
  { hotkey: "ctrl+z", description: "系统：撤销", type: "system" as const },
  { hotkey: "ctrl+y", description: "系统：重做", type: "system" as const },
  { hotkey: "ctrl+s", description: "系统：保存", type: "system" as const },
  { hotkey: "ctrl+n", description: "系统：新建窗口", type: "browser" as const },
  { hotkey: "ctrl+shift+n", description: "浏览器：新建隐身窗口", type: "browser" as const },
];

/**
 * 验证自定义搜索引擎 URL 的正则
 */
export const SEARCH_ENGINE_URL_PATTERN = /\{query\}/;
