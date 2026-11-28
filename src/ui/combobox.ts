import { foldText, matchesQuery } from '../model/text';
import { h } from './dom';
import { cls } from './forms';
import { icon } from './icons';
import { t } from '../i18n';

export interface ComboOption {
  value: string;
  label: string;
  /** Small text under the label (e.g. years). */
  hint?: string;
  /** Small pill after the label (e.g. marga). */
  badge?: string;
  /** Set to show the option disabled with this reason. */
  disabledReason?: string | null;
}

export interface ComboGroup {
  label: string;
  /** Shown first and styled green. */
  recommended?: boolean;
  options: ComboOption[];
}

export interface ComboboxConfig {
  label: string;
  placeholder?: string;
  value?: string | null;
  getGroups: () => ComboGroup[];
  /** Accept typed text that is not in the list (free-text value). */
  allowCustom?: boolean;
  customLabel?: (text: string) => string;
  onChange?: (value: string | null) => void;
  emptyText?: string;
  maxShown?: number;
}

export interface Combobox {
  element: HTMLElement;
  input: HTMLInputElement;
  readonly value: string | null;
  setValue(value: string | null): void;
}

let counter = 0;

export function createCombobox(config: ComboboxConfig): Combobox {
  const id = `combo-${++counter}`;
  const maxShown = config.maxShown ?? 100;
  let value: string | null = config.value ?? null;
  let query = '';
  let open = false;
  let active = -1;
  let rendered: ComboOption[] = [];
  let customText: string | null = null;

  const input = h('input', {
    class: `${cls.input} pr-8`,
    attrs: {
      type: 'text',
      role: 'combobox',
      autocomplete: 'off',
      'aria-label': config.label,
      'aria-autocomplete': 'list',
      'aria-expanded': 'false',
      'aria-controls': `${id}-list`,
      placeholder: config.placeholder,
    },
  });
  const chevron = h(
    'span',
    { class: 'pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-stone-400' },
    icon('chevronDown', 16),
  );
  const element = h('div', { class: 'relative', attrs: { 'data-combobox': '' } }, input, chevron);
  const list = h('div', {
    class:
      'scroll-thin fixed z-[70] max-h-72 overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 text-sm shadow-xl shadow-stone-900/15',
    attrs: { id: `${id}-list`, role: 'listbox', 'aria-label': config.label },
  });

  const allOptions = () => config.getGroups().flatMap((g) => g.options);
  const labelOf = (v: string | null) =>
    v === null ? '' : config.allowCustom ? v : (allOptions().find((o) => o.value === v)?.label ?? '');
  const showValue = () => {
    input.value = labelOf(value);
  };

  const position = () => {
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    list.style.left = `${r.left}px`;
    list.style.width = `${Math.max(r.width, 220)}px`;
    if (below < 240 && r.top > below) {
      list.style.top = '';
      list.style.bottom = `${window.innerHeight - r.top + 4}px`;
    } else {
      list.style.bottom = '';
      list.style.top = `${r.bottom + 4}px`;
    }
  };

  const optionEl = (option: ComboOption, recommended: boolean, index: number): HTMLElement => {
    const disabled = !!option.disabledReason;
    const selected = option.value === value;
    const isActive = index === active;
    const tone = disabled
      ? 'cursor-not-allowed text-stone-400'
      : recommended
        ? `cursor-pointer text-emerald-900 ${isActive ? 'bg-emerald-100' : 'bg-emerald-50/70 hover:bg-emerald-100/70'}`
        : `cursor-pointer text-stone-800 ${isActive ? 'bg-stone-100' : 'hover:bg-stone-50'}`;
    return h(
      'div',
      {
        class: `flex items-start gap-2 rounded-lg px-2.5 py-2 ${tone}`,
        attrs: {
          id: `${id}-opt-${index}`,
          role: 'option',
          'aria-selected': String(selected),
          'aria-disabled': disabled ? 'true' : undefined,
        },
        on: {
          pointerdown: (event) => event.preventDefault(),
          click: () => !disabled && choose(option.value),
        },
      },
      h(
        'span',
        { class: 'flex min-w-0 flex-1 flex-col' },
        h(
          'span',
          { class: 'flex items-center gap-1.5' },
          h('span', { class: 'truncate' }, option.label),
          option.badge &&
            h(
              'span',
              {
                class: `shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold ${
                  recommended ? 'bg-emerald-200/70 text-emerald-900' : 'bg-stone-100 text-stone-600'
                }`,
              },
              option.badge,
            ),
        ),
        (option.disabledReason || option.hint) &&
          h('span', { class: 'text-xs text-stone-400' }, option.disabledReason || option.hint),
      ),
      selected && icon('check', 15, recommended ? 'mt-0.5 text-emerald-700' : 'mt-0.5 text-brand-700'),
    );
  };

  const render = () => {
    const groups = config
      .getGroups()
      .map((g) => ({ ...g, options: g.options.filter((o) => matchesQuery(o.label, query)) }))
      .filter((g) => g.options.length > 0);
    const text = input.value.trim();
    customText =
      config.allowCustom && text && !allOptions().some((o) => foldText(o.label) === foldText(text)) ? text : null;

    rendered = [];
    const children: Node[] = [];
    let shown = 0;
    let hidden = 0;
    for (const group of groups) {
      const items: HTMLElement[] = [];
      for (const option of group.options) {
        if (shown >= maxShown) {
          hidden++;
          continue;
        }
        items.push(optionEl(option, !!group.recommended, rendered.length));
        rendered.push(option);
        shown++;
      }
      if (items.length === 0) continue;
      const headerId = `${id}-g-${children.length}`;
      children.push(
        h(
          'div',
          { attrs: { role: 'group', 'aria-labelledby': headerId }, class: 'py-0.5' },
          h(
            'div',
            {
              class: group.recommended
                ? 'mx-1 mb-0.5 flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800'
                : `${cls.sectionTitle} px-2.5 pt-1.5 pb-1`,
              attrs: { id: headerId },
            },
            group.label,
          ),
          ...items,
        ),
      );
    }
    // After the matches, so typing part of an existing name + Enter picks that name, not a new one.
    if (customText) {
      const index = rendered.length;
      rendered.push({ value: customText, label: customText });
      children.push(
        h(
          'div',
          {
            class: `flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-brand-800 ${active === index ? 'bg-brand-50' : 'hover:bg-brand-50'}`,
            attrs: { id: `${id}-opt-${index}`, role: 'option', 'aria-selected': 'false' },
            on: { pointerdown: (e) => e.preventDefault(), click: () => commitText() },
          },
          icon('plus', 15),
          config.customLabel?.(customText) ?? t('combo.useCustom', { text: customText }),
        ),
      );
    }
    if (hidden > 0) {
      children.push(h('p', { class: 'px-2.5 py-2 text-xs text-stone-500' }, t('combo.moreHidden', { n: hidden })));
    }
    if (rendered.length === 0) {
      children.push(h('p', { class: 'px-2.5 py-2 text-sm text-stone-500' }, config.emptyText ?? t('combo.noMatch')));
    }
    list.replaceChildren(...children);
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-opt-${active}`);
      list.querySelector(`#${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const reposition = () => open && position();
  const show = () => {
    if (open) return;
    open = true;
    active = -1;
    input.setAttribute('aria-expanded', 'true');
    input.dataset.comboboxOpen = 'true';
    document.body.appendChild(list);
    render();
    position();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
  };
  const hide = () => {
    if (!open) return;
    open = false;
    input.setAttribute('aria-expanded', 'false');
    delete input.dataset.comboboxOpen;
    input.removeAttribute('aria-activedescendant');
    list.remove();
    window.removeEventListener('scroll', reposition, true);
    window.removeEventListener('resize', reposition);
  };

  const setValue = (next: string | null) => {
    value = next;
    query = '';
    showValue();
  };
  const choose = (next: string | null) => {
    const changed = next !== value;
    setValue(next);
    hide();
    if (changed) config.onChange?.(value);
  };

  /** Free text, using an existing option's spelling when it differs only in case/accents/spaces. */
  const commitText = () => {
    const text = input.value.trim().replace(/\s+/g, ' ');
    const match = text ? allOptions().find((o) => !o.disabledReason && foldText(o.label) === foldText(text)) : undefined;
    choose(match ? match.value : text || null);
  };

  const move = (step: 1 | -1) => {
    if (rendered.length === 0) return;
    let i = active;
    for (let n = 0; n < rendered.length; n++) {
      i = (i + step + rendered.length) % rendered.length;
      if (!rendered[i]!.disabledReason) break;
    }
    active = i;
    render();
  };

  input.addEventListener('focus', () => {
    query = '';
    show();
    input.select();
  });
  input.addEventListener('click', show);
  input.addEventListener('input', () => {
    query = input.value;
    active = -1;
    show();
    render();
    if (rendered.length > 0 && !rendered[0]!.disabledReason && query.trim()) {
      active = 0;
      render();
    }
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      show();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      if (!open) return;
      event.preventDefault();
      const option = rendered[active];
      if (option === rendered.at(-1) && customText) commitText();
      else if (option && !option.disabledReason) choose(option.value);
      else if (config.allowCustom) commitText();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      hide();
      showValue();
    } else if (event.key === 'Tab') {
      hide();
    }
  });
  input.addEventListener('blur', () => {
    hide();
    if (config.allowCustom) commitText();
    else if (!input.value.trim()) choose(null); // emptied: clear the choice
    else showValue();
  });

  showValue();
  return {
    element,
    input,
    get value() {
      return value;
    },
    setValue,
  };
}
