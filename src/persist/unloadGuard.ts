import type { Store } from '../model/store';

export function installUnloadGuard(store: Store, target: Pick<Window, 'addEventListener' | 'removeEventListener'>) {
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!store.dirtySinceExport) return;
    event.preventDefault();
    event.returnValue = '';
  };
  target.addEventListener('beforeunload', onBeforeUnload);
  return () => target.removeEventListener('beforeunload', onBeforeUnload);
}
