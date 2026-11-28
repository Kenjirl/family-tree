export function makeDropdown(
  root: HTMLElement,
  trigger: HTMLButtonElement,
  menu: HTMLElement,
): { close(): void } {
  let open = false;
  const items = () => [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')];

  const onOutside = (event: Event) => {
    if (!root.contains(event.target as Node)) close();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      trigger.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      list[next]?.focus();
    }
  };
  const show = () => {
    open = true;
    menu.classList.remove('hidden');
    trigger.setAttribute('aria-expanded', 'true');
    items()[0]?.focus();
    document.addEventListener('pointerdown', onOutside);
    root.addEventListener('keydown', onKey);
  };
  const close = () => {
    if (!open) return;
    open = false;
    menu.classList.add('hidden');
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside);
    root.removeEventListener('keydown', onKey);
  };
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => (open ? close() : show()));
  return { close };
}
