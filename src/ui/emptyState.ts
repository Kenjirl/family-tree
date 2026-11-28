import type { AppContext } from './context';
import { h } from './dom';
import { cls } from './forms';
import { icon, type IconName } from './icons';
import { openAddPersonModal } from './modals/addPerson';
import { theme } from './theme';

export interface EmptyStateHandlers {
  onLoadSample: () => void;
  onImport: () => void;
}

function illustration(): HTMLElement {
  const { L, P, X } = theme.gender;
  const node = (x: number, y: number, c: { fill: string; border: string }) =>
    `<rect x="${x}" y="${y}" width="56" height="22" rx="7" fill="${c.fill}" stroke="${c.border}" stroke-width="1.5"/>` +
    `<rect x="${x + 10}" y="${y + 9}" width="26" height="4" rx="2" fill="${c.border}" opacity="0.45"/>`;
  const wrapper = h('div', { attrs: { 'aria-hidden': 'true' } });
  wrapper.innerHTML = `<svg viewBox="0 0 220 120" width="220" height="120" fill="none">
    <path d="M58 33v14h104V33M110 47v18M50 87V73h120v14M110 73v14" stroke="${theme.edge}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="110" cy="47" r="4" fill="${theme.edge}" stroke="#fff" stroke-width="2"/>
    ${node(30, 11, L)}${node(134, 11, P)}${node(22, 87, P)}${node(82, 87, L)}${node(142, 87, X)}
  </svg>`;
  return wrapper;
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50';

export function createEmptyState(ctx: AppContext, handlers: EmptyStateHandlers): HTMLElement {
  const choice = (title: string, text: string, iconName: IconName, onClick: () => void) =>
    h(
      'button',
      {
        class: `flex flex-col gap-0.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-left text-stone-800 transition-colors hover:border-stone-400 hover:bg-stone-50 ${FOCUS}`,
        attrs: { type: 'button' },
        on: { click: onClick },
      },
      h('span', { class: 'flex items-center gap-1.5 text-sm font-semibold' }, icon(iconName, 15, 'text-stone-500'), title),
      h('span', { class: 'text-xs text-stone-500' }, text),
    );

  const root = h(
    'div',
    { class: 'absolute inset-0 z-20 flex items-center justify-center overflow-y-auto p-6' },
    h(
      'div',
      { class: 'flex w-full max-w-md flex-col items-center gap-5 text-center' },
      illustration(),
      h(
        'div',
        { class: 'flex flex-col gap-1.5' },
        h('h2', { class: 'text-xl font-semibold text-stone-900' }, 'Mulai pohon keluarga Anda'),
        h(
          'p',
          { class: 'text-sm text-stone-500' },
          'Tambahkan orang pertama, lanjutkan dari file yang pernah diekspor, atau lihat contoh dulu.',
        ),
      ),
      h(
        'div',
        { class: 'grid w-full gap-2 sm:grid-cols-2' },
        h(
          'button',
          {
            class: `${cls.primary} py-2.5 sm:col-span-2`,
            attrs: { type: 'button' },
            on: { click: () => openAddPersonModal(ctx) },
          },
          icon('plus', 16),
          'Tambah orang pertama',
        ),
        choice('Impor file', 'Excel, CSV (ZIP), JSON, atau PNG hasil ekspor', 'upload', handlers.onImport),
        choice('Muat contoh', 'Keluarga Ahmad, 7 orang', 'tree', handlers.onLoadSample),
      ),
      h(
        'p',
        { class: 'flex items-center gap-1.5 text-xs text-stone-400' },
        icon('info', 13),
        'Data hanya tersimpan di browser ini dan tidak dikirim ke mana pun.',
      ),
    ),
  );

  const render = () => root.classList.toggle('hidden', ctx.store.tree.persons.length > 0);
  ctx.store.subscribe(render);
  render();
  return root;
}
