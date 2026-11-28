import { setTitle } from '../model/ops';
import { tryApply, type AppContext } from './context';
import { DATA_FORMAT_LABELS, IMAGE_FORMAT_LABELS, type ExportFormat } from './dataFiles';
import { h } from './dom';
import { cls } from './forms';
import { icon, type IconName } from './icons';
import { makeDropdown } from './menu';
import { isDesktop, onViewportChange } from './viewport';
import { toast } from './toast';
import { getLang, t, type Lang } from '../i18n';

export interface ToolbarHandlers {
  onNew: () => void;
  onImport: () => void;
  onExport: (format: ExportFormat) => void;
  onTidy: () => void;
  onLanguage: () => void;
}

const divider = () => h('span', { class: 'mx-1 hidden h-6 w-px bg-stone-200 sm:block', attrs: { 'aria-hidden': 'true' } });

function toolButton(label: string, iconName: IconName, onClick: () => void, title?: string): HTMLButtonElement {
  return h(
    'button',
    { class: cls.ghost, attrs: { type: 'button', title: title ?? label }, on: { click: onClick } },
    icon(iconName, 16),
    h('span', { class: 'hidden xl:inline' }, label),
  );
}

export function createToolbar(ctx: AppContext, handlers: ToolbarHandlers): HTMLElement {
  return h(
    'header',
    {
      class: 'relative z-20 flex h-14 shrink-0 items-center gap-1 border-b border-stone-200 bg-white px-3',
      attrs: { role: 'toolbar', 'aria-label': t('toolbar.label') },
    },
    paneToggle(ctx, 'left', t('toolbar.paneList')),
    createTitle(ctx),
    h(
      'div',
      { class: 'hidden items-center gap-1 md:flex' },
      divider(),
      toolButton(t('toolbar.new'), 'filePlus', handlers.onNew, t('toolbar.newTitle')),
      toolButton(t('toolbar.import'), 'upload', handlers.onImport, t('toolbar.importTitle')),
      createExportMenu(ctx, handlers.onExport),
      toolButton(t('toolbar.tidy'), 'layout', handlers.onTidy, t('toolbar.tidyTitle')),
      divider(),
    ),
    historyButton(ctx, 'undo'),
    historyButton(ctx, 'redo'),
    divider(),
    createSpouseToggle(ctx),
    h('div', { class: 'flex-1' }),
    createDirtyIndicator(ctx),
    createMobileMenu(ctx, handlers),
    createLangToggle(handlers.onLanguage),
    paneToggle(ctx, 'right', t('toolbar.panePanel')),
  );
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function historyButton(ctx: AppContext, action: 'undo' | 'redo'): HTMLElement {
  const mod = IS_MAC ? '⌘' : 'Ctrl+';
  const label = action === 'undo' ? t('toolbar.undo', { keys: `${mod}Z` }) : t('toolbar.redo', { keys: `${mod}${IS_MAC ? '⇧' : 'Shift+'}Z` });
  const button = h(
    'button',
    {
      class: `${cls.iconButton} disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent`,
      attrs: { type: 'button', 'aria-label': label, title: label },
      on: { click: () => (action === 'undo' ? ctx.store.undo() : ctx.store.redo()) },
    },
    icon(action, 17),
  );
  const render = () => (button.disabled = action === 'undo' ? !ctx.store.canUndo : !ctx.store.canRedo);
  ctx.store.subscribe(render);
  render();
  return button;
}

function paneToggle(ctx: AppContext, side: 'left' | 'right', name: string): HTMLElement {
  const state = side === 'left' ? ctx.showSidebar : ctx.showPanel;
  const paneX = side === 'left' ? 3 : 15;
  const svg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><rect x="${paneX}" y="4" width="6" height="16" rx="1" fill="currentColor" fill-opacity="var(--fill, 0.3)" stroke="none"/><line x1="${side === 'left' ? 9 : 15}" y1="4" x2="${side === 'left' ? 9 : 15}" y2="20"/></svg>`;
  const button = h('button', {
    class: cls.iconButton,
    attrs: { type: 'button' },
    on: {
      click: () => {
        if (isDesktop()) state.set(!state.value);
        else ctx.drawer.set(ctx.drawer.value === side ? null : side);
      },
    },
  });
  button.innerHTML = svg;
  const render = () => {
    const open = isDesktop() ? state.value : ctx.drawer.value === side;
    const label = t(open ? 'toolbar.closePane' : 'toolbar.openPane', { name });
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(open));
    button.style.setProperty('--fill', open ? '0.3' : '0');
  };
  state.subscribe(render);
  ctx.drawer.subscribe(render);
  onViewportChange(render);
  render();
  return button;
}

function createDirtyIndicator(ctx: AppContext): HTMLElement {
  const mark = h('span', { class: 'flex' });
  const label = h('span', { class: 'hidden whitespace-nowrap sm:inline' });
  const root = h(
    'span',
    { class: 'mr-1 flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset', attrs: { 'aria-live': 'polite' } },
    mark,
    label,
  );
  const render = () => {
    const dirty = ctx.store.dirtySinceExport;
    mark.replaceChildren(dirty ? h('span', { class: 'size-1.5 rounded-full bg-amber-500' }) : icon('check', 13));
    label.textContent = t(dirty ? 'dirty.yes' : 'dirty.no');
    root.title = t(dirty ? 'dirty.yesTitle' : 'dirty.noTitle');
    root.setAttribute('aria-label', label.textContent);
    root.classList.toggle('bg-amber-50', dirty);
    root.classList.toggle('text-amber-800', dirty);
    root.classList.toggle('ring-amber-200', dirty);
    root.classList.toggle('bg-emerald-50', !dirty);
    root.classList.toggle('text-emerald-700', !dirty);
    root.classList.toggle('ring-emerald-200', !dirty);
  };
  ctx.store.subscribe(render);
  render();
  return root;
}

const FORMAT_ICONS: Record<ExportFormat, IconName> = {
  xlsx: 'table',
  csv: 'table',
  json: 'code',
  'png-data': 'image',
  png: 'image',
  svg: 'image',
};

function menuItem(label: string, iconName: IconName, onClick: () => void): HTMLButtonElement {
  return h(
    'button',
    {
      class:
        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-stone-700 hover:bg-stone-100 focus:bg-stone-100 focus:outline-none',
      attrs: { type: 'button', role: 'menuitem' },
      on: { click: onClick },
    },
    icon(iconName, 16, 'text-stone-400'),
    label,
  );
}

const menuPanel = (align: 'left' | 'right', ...children: Node[]) =>
  h(
    'div',
    {
      class: `absolute top-full ${align === 'left' ? 'left-0' : 'right-0'} z-40 mt-1.5 hidden max-h-[calc(100dvh-5rem)] w-64 overflow-y-auto rounded-xl border border-stone-200 bg-white p-1.5 shadow-xl shadow-stone-900/10`,
      attrs: { role: 'menu' },
    },
    ...children,
  );
const groupLabel = (text: string) => h('p', { class: `${cls.sectionTitle} px-2.5 pt-2 pb-1` }, text);
const menuSeparator = () => h('div', { class: 'mx-1 my-1.5 border-t border-stone-100' });

function exportItems(onPick: (format: ExportFormat) => void): Node[] {
  const item = (format: ExportFormat, label: string) => menuItem(label, FORMAT_ICONS[format], () => onPick(format));
  return [
    groupLabel(t('export.dataGroup')),
    ...(Object.entries(DATA_FORMAT_LABELS) as [ExportFormat, string][]).map(([f, l]) => item(f, l)),
    menuSeparator(),
    groupLabel(t('export.imageGroup')),
    ...(Object.entries(IMAGE_FORMAT_LABELS) as [ExportFormat, string][]).map(([f, l]) => item(f, l)),
  ];
}

function createExportMenu(ctx: AppContext, onExport: (format: ExportFormat) => void): HTMLElement {
  const trigger = h(
    'button',
    { class: cls.ghost, attrs: { type: 'button', title: t('export.title') } },
    icon('download', 16),
    h('span', { class: 'hidden xl:inline' }, t('export.button')),
    icon('chevronDown', 14, 'text-stone-400'),
  );
  const menu = menuPanel('left', ...exportItems((format) => {
    dropdown.close();
    onExport(format);
  }));
  menu.setAttribute('aria-label', t('export.menuLabel'));
  const root = h('div', { class: 'relative' }, trigger, menu);
  const dropdown = makeDropdown(root, trigger, menu);

  const render = () => (trigger.disabled = ctx.store.tree.persons.length === 0);
  ctx.store.subscribe(render);
  render();
  return root;
}

function createMobileMenu(ctx: AppContext, handlers: ToolbarHandlers): HTMLElement {
  const trigger = h(
    'button',
    { class: cls.iconButton, attrs: { type: 'button', 'aria-label': t('menu.label'), title: t('menu.label') } },
    icon('more', 18),
  );
  const run = (action: () => void) => () => {
    dropdown.close();
    action();
  };
  const spouseCheck = h('span', { class: 'ml-auto text-brand-700' });
  const spouseItem = h(
    'button',
    {
      class:
        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-stone-700 hover:bg-stone-100 focus:bg-stone-100 focus:outline-none',
      attrs: { type: 'button', role: 'menuitemcheckbox' },
      on: { click: () => ctx.includeSpouses.set(!ctx.includeSpouses.value) },
    },
    icon('heart', 16, 'text-stone-400'),
    t('spouse.toggle'),
    spouseCheck,
  );
  const renderSpouse = (on: boolean) => {
    spouseItem.setAttribute('aria-checked', String(on));
    spouseCheck.replaceChildren(on ? icon('check', 16) : '');
  };
  ctx.includeSpouses.subscribe(renderSpouse);
  renderSpouse(ctx.includeSpouses.value);

  const exportGroup = h('div', {}, menuSeparator(), ...exportItems((format) => {
    dropdown.close();
    handlers.onExport(format);
  }));
  const menu = menuPanel(
    'right',
    menuItem(t('toolbar.newTitle'), 'filePlus', run(handlers.onNew)),
    menuItem(t('menu.importFile'), 'upload', run(handlers.onImport)),
    menuItem(t('menu.tidy'), 'layout', run(handlers.onTidy)),
    spouseItem,
    exportGroup,
  );
  menu.setAttribute('aria-label', t('menu.actions'));
  const root = h('div', { class: 'relative md:hidden' }, trigger, menu);
  const dropdown = makeDropdown(root, trigger, menu);
  const render = () => exportGroup.classList.toggle('hidden', ctx.store.tree.persons.length === 0);
  ctx.store.subscribe(render);
  render();
  return root;
}

function createSpouseToggle(ctx: AppContext): HTMLElement {
  const knob = h('span', {
    class: 'pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm ring-0 transition-transform',
  });
  const track = h(
    'button',
    {
      class:
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50',
      attrs: { type: 'button', role: 'switch', 'aria-label': t('spouse.toggleAria') },
      on: { click: () => ctx.includeSpouses.set(!ctx.includeSpouses.value) },
    },
    knob,
  );
  const render = (on: boolean) => {
    track.setAttribute('aria-checked', String(on));
    track.classList.toggle('bg-brand-600', on);
    track.classList.toggle('bg-stone-300', !on);
    knob.style.transform = on ? 'translateX(16px)' : 'translateX(0)';
  };
  ctx.includeSpouses.subscribe(render);
  render(ctx.includeSpouses.value);
  return h(
    'label',
    {
      class: 'ml-1 hidden cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-sm text-stone-600 select-none hover:text-stone-900 lg:flex',
      attrs: { title: t('spouse.toggleTitle') },
    },
    track,
    h('span', { class: 'whitespace-nowrap' }, t('spouse.toggle')),
  );
}

function createTitle(ctx: AppContext): HTMLElement {
  const text = h('span', { class: 'truncate' });
  const pencil = h('span', { class: 'text-stone-300 transition-colors group-hover:text-stone-500', attrs: { 'aria-hidden': 'true' } }, '✎');
  const display = h(
    'button',
    {
      class:
        'group flex max-w-[10rem] min-w-0 items-center sm:max-w-[16rem] gap-1.5 rounded-lg px-2 py-1 text-[15px] font-semibold text-stone-900 transition-colors hover:bg-stone-100',
      attrs: { type: 'button', title: t('title.edit'), 'aria-label': t('title.edit') },
      on: { click: () => startEdit() },
    },
    text,
    pencil,
  );
  const input = h('input', {
    class: 'w-64 rounded-lg border border-brand-600 px-2 py-1 text-[15px] font-semibold ring-3 ring-brand-500/20 focus:outline-none',
    attrs: { type: 'text', 'aria-label': t('title.label') },
  });
  const wrapper = h('div', { class: 'flex min-w-0 items-center' }, display);

  let editing = false;
  const finish = (save: boolean) => {
    if (!editing) return;
    editing = false;
    if (save && input.value.trim() !== ctx.store.tree.meta.title) {
      const message = tryApply(ctx.store, (t) => setTitle(t, input.value));
      if (message) toast(message, 'error');
    }
    wrapper.replaceChildren(display);
  };
  const startEdit = () => {
    editing = true;
    input.value = ctx.store.tree.meta.title;
    wrapper.replaceChildren(input);
    input.focus();
    input.select();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    else if (event.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));

  const render = () => {
    text.textContent = ctx.store.tree.meta.title;
    document.title = `${ctx.store.tree.meta.title} — Silsilah`;
  };
  ctx.store.subscribe(render);
  render();
  return wrapper;
}

function createLangToggle(onSwitch: () => void): HTMLElement {
  const option = (lang: Lang, text: string, name: string) => {
    const active = getLang() === lang;
    return h(
      'button',
      {
        class: `rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${active ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-900'}`,
        attrs: { type: 'button', lang, title: name, 'aria-label': name, 'aria-pressed': String(active) },
        on: { click: () => !active && onSwitch() },
      },
      text,
    );
  };
  return h(
    'div',
    { class: 'mr-1 flex shrink-0 items-center rounded-full bg-stone-100 p-0.5', attrs: { role: 'group', 'aria-label': t('lang.label') } },
    option('en', 'EN', 'English'),
    option('id', 'ID', 'Bahasa Indonesia'),
  );
}
