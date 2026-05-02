import baiduFavicon from "data-base64:/assets/baidu.ico";
import bingFavicon from "data-base64:/assets/bing.ico";
import googleFavicon from "data-base64:/assets/google.ico";
import { useCallback, useMemo } from "react";
import { BUILT_IN_SEARCH_ENGINES } from "~const";
import { useAllSearchEngines, useUserOptions } from "~store/options";
import type { SearchEngineConfig, SearchResult } from "~type";
import { generateSearchUrl } from "~utils/searchUtils";

/**
 * 搜索引擎相关配置
 * @returns 获取搜索引擎的搜索url和搜索项
 */
export function useSearchEngine() {
  const userOptions = useUserOptions();
  const allEngines = useAllSearchEngines();

  const currentEngineId = userOptions?.searchEngine;

  const currentEngine = useMemo(() => {
    return (
      allEngines.find((e) => e.id === currentEngineId) ||
      BUILT_IN_SEARCH_ENGINES[0]
    );
  }, [allEngines, currentEngineId]);

  const getSearchUrl = useCallback(
    (keyword: string, engine?: SearchEngineConfig) => {
      const targetEngine = engine || currentEngine;
      return generateSearchUrl(targetEngine.searchUrl, keyword);
    },
    [currentEngine]
  );

  const getSearchFavicon = useCallback(() => {
    switch (currentEngineId) {
      case "google":
        return googleFavicon;
      case "bing":
        return bingFavicon;
      case "baidu":
        return baiduFavicon;
      default:
        return googleFavicon;
    }
  }, [currentEngineId]);

  const upFirstLetter = (keyword?: string) => {
    return keyword?.charAt(0).toUpperCase() + keyword?.slice(1);
  };

  const getSearchItem = useCallback(
    (keyword: string, engine?: SearchEngineConfig): SearchResult => {
      const targetEngine = engine || currentEngine;

      return {
        id: `search-${targetEngine.id}`,
        title: `在 ${targetEngine.label} 中搜索 "${keyword}"`,
        url: getSearchUrl(keyword, targetEngine),
        favicon: getSearchFavicon(),
        type: "search",
        titlePinyin: "",
        titlePinyinInitials: "",
        searchEngine: targetEngine,
      };
    },
    [currentEngine, getSearchUrl, getSearchFavicon]
  );

  return {
    getSearchUrl: useCallback(getSearchUrl, [getSearchUrl]),
    getSearchItem: useCallback(getSearchItem, [getSearchItem]),
    currentEngine,
    allEngines,
  };
}
