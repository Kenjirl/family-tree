const desktopQuery = typeof matchMedia === 'function' ? matchMedia('(min-width: 48rem)') : null;

export function isDesktop(): boolean {
  return desktopQuery?.matches ?? true;
}

export function onViewportChange(listener: (desktop: boolean) => void): void {
  desktopQuery?.addEventListener('change', (event) => listener(event.matches));
}
