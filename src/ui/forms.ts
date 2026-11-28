import { GENDER_LABELS } from './labels';
import { h } from './dom';
import type { Gender } from '../model/types';
import { t } from '../i18n';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50';

export const cls = {
  input:
    'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 transition-colors hover:border-stone-400 focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-500/20',
  label: 'mb-1.5 block text-xs font-medium text-stone-600',
  primary: `inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`,
  secondary: `inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`,
  outline: `inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50 ${focusRing}`,
  dangerSolid: `inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 active:bg-red-800 ${focusRing}`,
  danger: `inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 ${focusRing}`,
  error: 'rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700',
  ghost: `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${focusRing}`,
  iconButton: `inline-flex size-8 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 ${focusRing}`,
  sectionTitle: 'text-xs font-semibold text-stone-500',
} as const;

let fieldCounter = 0;

export function field(label: string, control: HTMLElement, extraClass = ''): HTMLElement {
  // A wrapper (e.g. a combobox) labels its inner input.
  const target = control.matches('input, select, textarea') ? control : (control.querySelector('input') ?? control);
  const id = target.id || `field-${++fieldCounter}`;
  target.id = id;
  return h('div', { class: extraClass }, h('label', { class: cls.label, attrs: { for: id } }, label), control);
}

export function textInput(attrs: Record<string, string | boolean | undefined> = {}): HTMLInputElement {
  return h('input', { class: cls.input, attrs: { type: 'text', autocomplete: 'off', ...attrs } });
}

export function selectInput<T extends string>(
  options: Record<T, string>,
  value: T,
  attrs: Record<string, string | boolean | undefined> = {},
): HTMLSelectElement {
  const select = h(
    'select',
    { class: cls.input, attrs },
    ...Object.entries<string>(options).map(([v, label]) => h('option', { attrs: { value: v } }, label)),
  );
  select.value = value;
  return select;
}

export function genderSelect(value: Gender = 'X', attrs: Record<string, string | boolean | undefined> = {}) {
  return selectInput<Gender>(GENDER_LABELS, value, attrs);
}

export function errorBox(): { element: HTMLElement; show(message: string | null): void } {
  const element = h('p', { class: `${cls.error} hidden`, attrs: { role: 'alert' } });
  return {
    element,
    show(message) {
      element.textContent = message ?? '';
      element.classList.toggle('hidden', !message);
    },
  };
}

export const DATE_PLACEHOLDER = t('date.placeholder');
