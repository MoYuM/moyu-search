import { COMMON_CONFLICT_HOTKEYS } from "~const";
import type { HotkeyConflict } from "~type";
import { compareHotkeys, normalizeHotkey } from "./searchUtils";

/**
 * 检测快捷键是否与已知的浏览器/系统快捷键冲突
 */
export function detectHotkeyConflict(
  hotkey: string,
  existingHotkeys: string[] = []
): HotkeyConflict | null {
  const normalizedHotkey = normalizeHotkey(hotkey);

  for (const conflict of COMMON_CONFLICT_HOTKEYS) {
    if (compareHotkeys(hotkey, conflict.hotkey)) {
      return {
        hotkey: normalizedHotkey,
        conflictType: conflict.type,
        description: conflict.description,
      };
    }
  }

  for (const existing of existingHotkeys) {
    if (compareHotkeys(hotkey, existing)) {
      return {
        hotkey: normalizedHotkey,
        conflictType: "extension",
        description: "与扩展内其他功能的快捷键冲突",
      };
    }
  }

  return null;
}

/**
 * 检测快捷键是否可能冲突（简化版本）
 */
export function hasHotkeyConflict(
  hotkey: string,
  existingHotkeys: string[] = []
): boolean {
  return detectHotkeyConflict(hotkey, existingHotkeys) !== null;
}

/**
 * 获取冲突的详细信息
 */
export function getConflictDetails(hotkey: string): string | null {
  const conflict = detectHotkeyConflict(hotkey);
  return conflict ? conflict.description : null;
}
