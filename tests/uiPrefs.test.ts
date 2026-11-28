import { describe, expect, it } from 'vitest';
import { DEFAULT_UI_PREFS, loadUiPrefs, parseUiPrefs, saveUiPrefs, UI_PREFS_KEY } from '../src/ui/uiPrefs';

describe('ui prefs (side panes open/closed)', () => {
  it('defaults to both panes open, also for bad data', () => {
    expect(parseUiPrefs(null)).toEqual(DEFAULT_UI_PREFS);
    expect(parseUiPrefs('nope')).toEqual(DEFAULT_UI_PREFS);
    expect(parseUiPrefs('{"sidebar":"x","lang":"fr"}')).toEqual(DEFAULT_UI_PREFS);
  });

  it('round-trips through storage', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    saveUiPrefs(storage, { sidebar: false, panel: true, lang: 'en' });
    expect(data.has(UI_PREFS_KEY)).toBe(true);
    expect(loadUiPrefs(storage)).toEqual({ sidebar: false, panel: true, lang: 'en' });
  });
});
