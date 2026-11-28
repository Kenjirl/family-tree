import { en } from './en';
import { id } from './id';

export type Lang = 'id' | 'en';
export type MessageKey = keyof typeof id;
export type Params = Record<string, string | number>;

export const LANGS: Lang[] = ['id', 'en'];
export const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { id, en };

let current: Lang = 'id';

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** BCP 47 tag for Intl / `<html lang>`. */
export function locale(): string {
  return current === 'en' ? 'en-GB' : 'id-ID';
}

/** Translated text; `{name}` placeholders are filled from `params`. */
export function t(key: MessageKey, params?: Params): string {
  const text = DICTIONARIES[current][key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}
