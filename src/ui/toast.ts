import { h } from './dom';
import { icon } from './icons';

let region: HTMLElement | undefined;

function ensureRegion(): HTMLElement {
  if (!region || !region.isConnected) {
    region = h('div', {
      class: 'pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    document.body.appendChild(region);
  }
  return region;
}

export function toast(message: string, kind: 'info' | 'error' = 'info', durationMs = 2500): void {
  const color = kind === 'error' ? 'bg-red-600' : 'bg-stone-900';
  const el = h(
    'div',
    { class: `toast-in flex max-w-md items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-white shadow-xl shadow-stone-900/20 ${color}` },
    icon(kind === 'error' ? 'alert' : 'check', 16, kind === 'error' ? 'text-red-100' : 'text-emerald-400'),
    message,
  );
  ensureRegion().appendChild(el);
  setTimeout(() => el.remove(), durationMs);
}
