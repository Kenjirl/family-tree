export type SelectionListener = (id: string | null) => void;

export interface Selection {
  readonly id: string | null;
  set(id: string | null): void;
  subscribe(listener: SelectionListener): () => void;
}

export function createSelection(): Selection {
  let current: string | null = null;
  const listeners = new Set<SelectionListener>();
  return {
    get id() {
      return current;
    },
    set(id) {
      if (id === current) return;
      current = id;
      for (const listener of listeners) listener(current);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
