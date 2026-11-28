import { h } from './dom';

export interface Banner {
  element: HTMLElement;
  show(visible: boolean): void;
}

export function createStorageBanner(): Banner {
  const element = h(
    'div',
    {
      class: 'hidden border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900',
      attrs: { role: 'alert' },
    },
    'Penyimpanan otomatis tidak tersedia, segera ekspor data Anda.',
  );
  return { element, show: (visible) => element.classList.toggle('hidden', !visible) };
}
