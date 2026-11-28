import { h } from './dom';
import type { Drawer } from './context';
import { icon } from './icons';
import type { Observable } from './observable';
import { isDesktop, onViewportChange } from './viewport';
import { t } from '../i18n';

export interface LayoutParts {
  toolbar: HTMLElement;
  banner: HTMLElement;
  sidebar: HTMLElement;
  panel: HTMLElement;
  overlay: HTMLElement;
  controls: HTMLElement;
  showSidebar: Observable<boolean>;
  showPanel: Observable<boolean>;
  drawer: Observable<Drawer>;
}

export interface AppLayout {
  root: HTMLElement;
  canvas: HTMLElement;
  main: HTMLElement;
}

const PANE_BASE =
  'fixed inset-y-0 z-40 flex transition-transform duration-200 ease-out motion-reduce:transition-none md:static md:z-auto md:translate-x-0 md:shadow-none md:transition-none';

function bindPane(pane: HTMLElement, side: 'left' | 'right', open: Observable<boolean>, drawer: Observable<Drawer>, title: string): void {
  pane.classList.add(...PANE_BASE.split(' '), side === 'left' ? 'left-0' : 'right-0');
  pane.prepend(
    h(
      'div',
      { class: `flex items-center justify-between md:hidden ${side === 'left' ? '-mb-1' : 'border-b border-stone-100 px-4 py-2'}` },
      // The sidebar's own list heading already names the left drawer.
      h('span', { class: side === 'left' ? 'sr-only' : 'text-sm font-semibold text-stone-900' }, title),
      h(
        'button',
        {
          class: 'ml-auto inline-flex size-9 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100',
          attrs: { type: 'button', 'aria-label': t('pane.close', { name: title.toLowerCase() }) },
          on: { click: () => drawer.set(null) },
        },
        icon('x', 18),
      ),
    ),
  );
  const closedShift = side === 'left' ? '-translate-x-full' : 'translate-x-full';
  const render = () => {
    const mobileOpen = drawer.value === side;
    pane.classList.toggle('md:flex', open.value);
    pane.classList.toggle('md:hidden', !open.value);
    pane.classList.toggle(closedShift, !mobileOpen);
    pane.classList.toggle('max-md:invisible', !mobileOpen);
    pane.classList.toggle('shadow-2xl', mobileOpen);
    const visible = isDesktop() ? open.value : mobileOpen;
    pane.setAttribute('aria-hidden', String(!visible));
  };
  open.subscribe(render);
  drawer.subscribe(render);
  onViewportChange(render);
  render();
}

export function createLayout(parts: LayoutParts): AppLayout {
  // Cytoscape forces `position: relative` on its container, so position a wrapper instead.
  const canvas = h('div', { class: 'h-full w-full' });

  bindPane(parts.sidebar, 'left', parts.showSidebar, parts.drawer, t('pane.members'));
  bindPane(parts.panel, 'right', parts.showPanel, parts.drawer, t('pane.detail'));
  const backdrop = h('div', {
    class: 'fixed inset-0 z-30 hidden bg-stone-900/30 md:hidden',
    attrs: { 'aria-hidden': 'true' },
    on: { click: () => parts.drawer.set(null) },
  });
  const renderBackdrop = () => backdrop.classList.toggle('hidden', parts.drawer.value === null);
  parts.drawer.subscribe(renderBackdrop);
  onViewportChange((desktop) => desktop && parts.drawer.set(null));

  const main = h(
    'main',
    { class: 'canvas-grid relative min-w-0 flex-1', attrs: { 'aria-label': t('canvas.label') } },
    h('div', { class: 'absolute inset-0' }, canvas),
    parts.controls,
    parts.overlay,
  );

  const root = h(
    'div',
    { class: 'flex h-full flex-col bg-stone-50 font-sans text-stone-900' },
    parts.toolbar,
    parts.banner,
    backdrop,
    h(
      'div',
      { class: 'flex min-h-0 flex-1' },
      parts.sidebar,
      main,
      parts.panel,
    ),
  );

  return { root, canvas, main };
}
