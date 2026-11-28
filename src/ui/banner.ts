import { h } from './dom';
import { t } from '../i18n';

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
    t('banner.storageUnavailable'),
  );
  return { element, show: (visible) => element.classList.toggle('hidden', !visible) };
}
