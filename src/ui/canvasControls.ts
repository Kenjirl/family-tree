import type { AppContext } from './context';
import { h } from './dom';
import { cls } from './forms';
import { icon, type IconName } from './icons';
import { theme } from './theme';
import { t } from '../i18n';

export function createCanvasControls(ctx: AppContext): HTMLElement {
  const button = (label: string, iconName: IconName, onClick: () => void) =>
    h(
      'button',
      { class: cls.iconButton, attrs: { type: 'button', 'aria-label': label, title: label }, on: { click: onClick } },
      icon(iconName, 17),
    );

  const zoom = h(
    'div',
    {
      class:
        'pointer-events-auto ml-auto flex flex-col gap-0.5 rounded-xl border border-stone-200 bg-white/95 p-1 shadow-lg shadow-stone-900/5 backdrop-blur',
      attrs: { role: 'group', 'aria-label': t('controls.label') },
    },
    button(t('controls.zoomIn'), 'zoomIn', () => ctx.view?.zoomBy(1.25)),
    button(t('controls.zoomOut'), 'zoomOut', () => ctx.view?.zoomBy(0.8)),
    h('span', { class: 'mx-1.5 my-0.5 h-px bg-stone-100' }),
    button(t('controls.fit'), 'fit', () => ctx.view?.fit()),
  );

  const swatch = (fill: string, border: string) => {
    const el = h('span', { class: 'inline-block h-3 w-4 rounded-[4px] border-[1.5px]', attrs: { 'aria-hidden': 'true' } });
    el.style.backgroundColor = fill;
    el.style.borderColor = border;
    return el;
  };
  const line = (dashed: boolean) => {
    const el = h('span', { class: 'inline-block w-5 border-t-[1.5px]', attrs: { 'aria-hidden': 'true' } });
    el.style.borderColor = theme.edge;
    el.style.borderTopStyle = dashed ? 'dashed' : 'solid';
    return el;
  };
  const item = (mark: HTMLElement, text: string) => h('li', { class: 'flex items-center gap-2' }, mark, text);

  const legend = h(
    'div',
    {
      class:
        'pointer-events-auto hidden rounded-xl border border-stone-200 bg-white/95 px-3 py-2.5 text-[11px] text-stone-600 shadow-lg shadow-stone-900/5 backdrop-blur xl:block',
      attrs: { role: 'note', 'aria-label': t('legend.label') },
    },
    h(
      'ul',
      { class: 'grid grid-cols-2 gap-x-4 gap-y-1.5' },
      item(swatch(theme.gender.L.fill, theme.gender.L.border), t('gender.L')),
      item(line(false), t('legend.solid')),
      item(swatch(theme.gender.P.fill, theme.gender.P.border), t('gender.P')),
      item(line(true), t('legend.dashed')),
      item(swatch(theme.gender.X.fill, theme.gender.X.border), t('gender.X')),
      item(swatch(theme.deceasedFill, theme.deceasedBorder), t('legend.deceased')),
    ),
  );

  const detailName = h('span', { class: 'truncate' });
  const detailPill = h(
    'button',
    {
      class:
        'pointer-events-auto hidden min-w-0 items-center gap-2 rounded-full bg-stone-900 py-2 pr-3 pl-4 text-sm font-medium text-white shadow-xl shadow-stone-900/20',
      attrs: { type: 'button' },
      on: { click: () => ctx.drawer.set('right') },
    },
    detailName,
    h('span', { class: 'shrink-0 text-stone-300' }, t('controls.viewDetail')),
  );
  const renderPill = () => {
    const person = ctx.selection.id ? ctx.store.tree.persons.find((p) => p.id === ctx.selection.id) : undefined;
    detailName.textContent = person?.name ?? '';
    detailPill.classList.toggle('max-md:flex', !!person);
  };
  ctx.selection.subscribe(renderPill);
  ctx.store.subscribe(renderPill);

  const root = h(
    'div',
    { class: 'pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-3' },
    legend,
    detailPill,
    zoom,
  );
  const render = () => root.classList.toggle('hidden', ctx.store.tree.persons.length === 0);
  ctx.store.subscribe(render);
  render();
  return root;
}
