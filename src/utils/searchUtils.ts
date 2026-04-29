import type { SearchResult, SortType, TabGroup } from "~type";

/**
 * 从 URL 中提取域名
 */
export function extractDomain(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return url;
  }
}

/**
 * 将搜索结果按域名分组
 */
export function groupTabsByDomain(
  items: SearchResult[],
  expandedDomains: Set<string> = new Set()
): TabGroup[] {
  const groups = new Map<string, TabGroup>();

  for (const item of items) {
    if (item.type !== "tab") continue;

    const domain = extractDomain(item.url);

    if (!groups.has(domain)) {
      groups.set(domain, {
        domain,
        name: domain,
        items: [],
        isExpanded: expandedDomains.size === 0 ? true : expandedDomains.has(domain),
        favicon: item.favicon,
      });
    }

    const group = groups.get(domain)!;
    group.items.push(item);

    if (!group.favicon && item.favicon) {
      group.favicon = item.favicon;
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    return b.items.length - a.items.length;
  });
}

/**
 * 按排序类型对搜索结果进行排序
 */
export function sortSearchResults(
  results: SearchResult[],
  sortType: SortType,
  fuseScores?: Map<string, number>
): SearchResult[] {
  const sorted = [...results];

  switch (sortType) {
    case "lastAccessed":
      return sorted.sort((a, b) => {
        const timeA = a.lastAccessed || a.lastVisitTime || 0;
        const timeB = b.lastAccessed || b.lastVisitTime || 0;
        return timeB - timeA;
      });

    case "openTime":
      return sorted.sort((a, b) => {
        const idA = Number.parseInt(a.id, 10) || 0;
        const idB = Number.parseInt(b.id, 10) || 0;
        return idB - idA;
      });

    case "relevance":
    default:
      if (fuseScores && fuseScores.size > 0) {
        return sorted.sort((a, b) => {
          const scoreA = fuseScores.get(a.id) || 1;
          const scoreB = fuseScores.get(b.id) || 1;
          return scoreA - scoreB;
        });
      }
      return sorted;
  }
}

/**
 * 规范化快捷键字符串
 */
export function normalizeHotkey(hotkey: string): string {
  return hotkey
    .toLowerCase()
    .split("+")
    .sort((a, b) => {
      const order = ["ctrl", "cmd", "alt", "shift", "meta"];
      const indexA = order.indexOf(a);
      const indexB = order.indexOf(b);
      if (indexA === -1 && indexB === -1) return a.localeCompare(b);
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    })
    .join("+");
}

/**
 * 比较两个快捷键是否相同（忽略顺序）
 */
export function compareHotkeys(hotkey1: string, hotkey2: string): boolean {
  return normalizeHotkey(hotkey1) === normalizeHotkey(hotkey2);
}

/**
 * 从搜索查询中提取搜索引擎前缀
 * 格式: "prefix:query" 或 "prefix query"
 */
export function extractSearchEnginePrefix(
  query: string
): { prefix: string | null; query: string } {
  const trimmedQuery = query.trim();

  const colonMatch = trimmedQuery.match(/^([a-zA-Z]+):\s*(.*)$/);
  if (colonMatch && colonMatch[1]) {
    return {
      prefix: colonMatch[1].toLowerCase(),
      query: colonMatch[2] || "",
    };
  }

  const spaceMatch = trimmedQuery.match(/^([a-zA-Z]+)\s+(.*)$/);
  if (spaceMatch && spaceMatch[1]) {
    return {
      prefix: spaceMatch[1].toLowerCase(),
      query: spaceMatch[2] || "",
    };
  }

  return {
    prefix: null,
    query: trimmedQuery,
  };
}

/**
 * 生成搜索 URL
 */
export function generateSearchUrl(searchUrlTemplate: string, query: string): string {
  return searchUrlTemplate.replace("{query}", encodeURIComponent(query));
}
