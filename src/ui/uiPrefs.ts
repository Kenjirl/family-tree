import type { Lang } from '../i18n';
import type { StorageLike } from '../persist/autosave';

export const UI_PREFS_KEY = 'silsilah:ui';

export interface UiPrefs {
  sidebar: boolean;
  panel: boolean;
  lang: Lang;
}

export const DEFAULT_UI_PREFS: UiPrefs = { sidebar: true, panel: true, lang: 'en' };

export function parseUiPrefs(raw: string | null): UiPrefs {
  try {
    const data: unknown = raw ? JSON.parse(raw) : null;
    if (typeof data !== 'object' || data === null) return { ...DEFAULT_UI_PREFS };
    const record = data as Record<string, unknown>;
    return {
      sidebar: typeof record.sidebar === 'boolean' ? record.sidebar : DEFAULT_UI_PREFS.sidebar,
      panel: typeof record.panel === 'boolean' ? record.panel : DEFAULT_UI_PREFS.panel,
      lang: record.lang === 'en' || record.lang === 'id' ? record.lang : DEFAULT_UI_PREFS.lang,
    };
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function loadUiPrefs(storage: StorageLike | undefined): UiPrefs {
  try {
    return parseUiPrefs(storage?.getItem(UI_PREFS_KEY) ?? null);
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPrefs(storage: StorageLike | undefined, prefs: UiPrefs): void {
  try {
    storage?.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are optional.
  }
}
