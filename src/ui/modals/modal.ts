import { h } from '../dom';

export interface ModalOptions {
  title: string;
  body: Node;
  actions: HTMLElement[];
  onClose?: () => void;
  wide?: boolean;
}

export interface ModalHandle {
  close(): void;
  element: HTMLElement;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let counter = 0;
// Open modals, topmost last; only the topmost one handles keys.
const stack: HTMLElement[] = [];

export function openModal(options: ModalOptions): ModalHandle {
  const previousFocus = document.activeElement as HTMLElement | null;
  const titleId = `modal-title-${++counter}`;

  const dialog = h(
    'div',
    {
      class: `modal-in scroll-thin flex max-h-full w-full flex-col overflow-y-auto rounded-xl bg-white p-6 shadow-xl ring-1 ring-stone-900/5 ${options.wide ? 'max-w-lg' : 'max-w-md'}`,
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    },
    h('h2', { class: 'mb-4 text-lg font-semibold tracking-tight text-stone-900', attrs: { id: titleId } }, options.title),
    options.body,
    h('div', { class: 'mt-6 flex flex-wrap justify-end gap-2' }, ...options.actions),
  );

  const backdrop = h(
    'div',
    { class: 'fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4' },
    dialog,
  );

  // Hide everything behind the modal from keyboard and screen readers; live regions (toasts) stay.
  const inerted = [...document.body.children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && !el.inert && !el.hasAttribute('aria-live'),
  );

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeydown, true);
    stack.splice(stack.indexOf(backdrop), 1);
    backdrop.remove();
    for (const el of inerted) el.inert = false;
    previousFocus?.focus();
    options.onClose?.();
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (stack[stack.length - 1] !== backdrop) return;
    if (event.key === 'Escape') {
      // An open dropdown handles Esc itself.
      if ((document.activeElement as HTMLElement | null)?.dataset.comboboxOpen) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.tabIndex >= 0 && el.getClientRects().length > 0,
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener('keydown', onKeydown, true);
  for (const el of inerted) el.inert = true;
  stack.push(backdrop);
  document.body.appendChild(backdrop);
  (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog.querySelector<HTMLElement>(FOCUSABLE))?.focus();

  return { close, element: backdrop };
}
