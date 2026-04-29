import { forwardRef, useMemo } from "react";
import { NORMAL_KEYS } from "~const";
import {
  DEFAULT_BANG_SEARCH_URLS,
  findSearchEngineByPrefix,
  useAllSearchEngines,
  useUserOptions,
} from "~store/options";
import type { BangName, BangShortcut, SearchEngineConfig } from "~type";
import { extractSearchEnginePrefix, generateSearchUrl } from "~utils/searchUtils";
import { t } from "~utils/i18n";
import { Key } from "../../key";
import HotkeyIcon from "./hotkeyIcon";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onKeyUp?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  bangMode?: BangShortcut | null;
  onBangModeChange?: (bang: BangShortcut | null) => void;
  searchEngineMode?: SearchEngineConfig | null;
  onSearchEngineModeChange?: (engine: SearchEngineConfig | null) => void;
  onDirectSearch?: (searchUrl: string) => void;
}

const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  (props, ref) => {
    const {
      value,
      onChange,
      onKeyUp,
      bangMode,
      onBangModeChange,
      searchEngineMode,
      onSearchEngineModeChange,
      onDirectSearch,
    } = props;

    const userOptions = useUserOptions();
    const allEngines = useAllSearchEngines();

    const currentEngine = useMemo(() => {
      if (searchEngineMode) {
        return searchEngineMode;
      }
      return allEngines.find((e) => e.id === userOptions.searchEngine);
    }, [searchEngineMode, userOptions.searchEngine, allEngines]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = e.target.value;
      onChange(newValue);
      e.stopPropagation();

      if (!searchEngineMode && newValue.trim()) {
        const { prefix, query } = extractSearchEnginePrefix(newValue);
        if (prefix) {
          const engine = findSearchEngineByPrefix(prefix, allEngines);
          if (engine) {
            onSearchEngineModeChange?.(engine);
            onChange(query);
            return;
          }
        }
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      const key = e.key.toLowerCase();

      if (e.ctrlKey && e.key.toLowerCase() === "p") {
        return;
      }

      if (e.key === "Tab" && !bangMode && value.trim() && !searchEngineMode) {
        e.preventDefault();
        const bangConfig = userOptions?.bangConfig || {};

        const matchedBangName = Object.keys(bangConfig).find(
          (bangName) => bangConfig[bangName as BangName] === value.trim(),
        ) as BangName | undefined;

        if (matchedBangName) {
          const matchedBang = {
            keyword: bangConfig[matchedBangName],
            name: matchedBangName,
            searchUrl: DEFAULT_BANG_SEARCH_URLS[matchedBangName] || "",
          };
          onChange("");
          onBangModeChange?.(matchedBang);
          return;
        }
      }

      if (e.key === "Backspace" && bangMode && value === "") {
        e.preventDefault();
        onBangModeChange?.(null);
        return;
      }

      if (e.key === "Backspace" && searchEngineMode && value === "") {
        e.preventDefault();
        onSearchEngineModeChange?.(null);
        return;
      }

      if (e.key === "Enter" && (bangMode || searchEngineMode) && value.trim()) {
        e.preventDefault();
        let searchUrl: string;
        if (bangMode) {
          searchUrl = bangMode.searchUrl.replace("{query}", encodeURIComponent(value));
        } else if (searchEngineMode) {
          searchUrl = generateSearchUrl(searchEngineMode.searchUrl, value);
        } else {
          return;
        }
        onDirectSearch?.(searchUrl);
        return;
      }

      if (NORMAL_KEYS.includes(key)) {
        e.stopPropagation();
      }
    };

    const handleKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
      onKeyUp?.(e);
    };

    const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
      const key = e.key.toLowerCase();

      if (NORMAL_KEYS.includes(key)) {
        e.stopPropagation();
      }
    };

    const handleInput = (e: React.FormEvent<HTMLInputElement>) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleCompositionStart = (
      e: React.CompositionEvent<HTMLInputElement>,
    ) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleCompositionEnd = (
      e: React.CompositionEvent<HTMLInputElement>,
    ) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleCompositionUpdate = (
      e: React.CompositionEvent<HTMLInputElement>,
    ) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const getPlaceholder = () => {
      if (bangMode) {
        return t("bangSearchPlaceholder", { name: bangMode.name });
      }
      if (searchEngineMode) {
        return t("searchEnginePlaceholder", { name: searchEngineMode.label });
      }
      return t("searchPlaceholder");
    };

    return (
      <div className="flex items-center gap-3 w-full px-2">
        {bangMode && (
          <div className="rounded-2xl bg-cyan-500 px-3 py-2 text-sm font-semibold text-white shadow-xl shadow-cyan-500/50">
            {bangMode.name}
          </div>
        )}
        {searchEngineMode && !bangMode && (
          <div className="rounded-2xl bg-blue-500 px-3 py-2 text-sm font-semibold text-white shadow-xl shadow-blue-500/50">
            {searchEngineMode.label}
          </div>
        )}
        <input
          ref={ref}
          tabIndex={-1}
          className="w-full h-12 rounded-xl text-lg outline-none border-none focus:ring-0 shadow-none placeholder-gray-400 dark:placeholder-gray-500 bg-transparent text-gray-900 dark:text-gray-100"
          style={{ boxShadow: "none", border: "none" }}
          value={value}
          onChange={handleChange}
          onInput={handleInput}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onCompositionUpdate={handleCompositionUpdate}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onKeyPress={handleKeyPress}
          placeholder={getPlaceholder()}
        />
        <div className="flex items-center text-gray-400 dark:text-gray-500 gap-2">
          <span>{currentEngine?.label || "Search"}</span>
          <HotkeyIcon keys={[Key.Shift, Key.Enter]} />
        </div>
      </div>
    );
  },
);

SearchInput.displayName = "SearchInput";

export default SearchInput;
