import type { Op } from './ops';
import type { FamilyTree } from './types';

export type StoreChange =
  | { kind: 'apply' }
  | { kind: 'replace' }
  | { kind: 'exported' }
  | { kind: 'history' };

export const HISTORY_LIMIT = 50;

export type StoreListener = (tree: FamilyTree, change: StoreChange) => void;

export interface Store {
  readonly tree: FamilyTree;
  readonly dirtySinceExport: boolean;
  apply(op: Op): void;
  replace(tree: FamilyTree, opts?: { dirty?: boolean }): void;
  markExported(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  undo(): boolean;
  redo(): boolean;
  subscribe(listener: StoreListener): () => void;
}

export interface StoreOptions {
  dirty?: boolean;
  now?: () => string;
  historyLimit?: number;
}

export function createStore(initial: FamilyTree, options: StoreOptions = {}): Store {
  const now = options.now ?? (() => new Date().toISOString());
  const limit = options.historyLimit ?? HISTORY_LIMIT;
  let tree = initial;
  let dirty = options.dirty ?? false;
  // Undo back to the exported tree makes it "not dirty" again.
  let exportedTree: FamilyTree | null = dirty ? null : initial;
  let past: FamilyTree[] = [];
  let future: FamilyTree[] = [];
  const listeners = new Set<StoreListener>();

  const emit = (change: StoreChange) => {
    for (const listener of listeners) listener(tree, change);
  };

  return {
    get tree() {
      return tree;
    },
    get dirtySinceExport() {
      return dirty;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    apply(op) {
      const next = op(tree);
      if (next === tree) return;
      past.push(tree);
      if (past.length > limit) past.shift();
      future = [];
      tree = { ...next, meta: { ...next.meta, updatedAt: now() } };
      dirty = true;
      emit({ kind: 'apply' });
    },
    replace(next, opts = {}) {
      tree = next;
      dirty = opts.dirty ?? false;
      exportedTree = dirty ? null : next;
      past = [];
      future = [];
      emit({ kind: 'replace' });
    },
    markExported() {
      exportedTree = tree;
      if (!dirty) return;
      dirty = false;
      emit({ kind: 'exported' });
    },
    undo() {
      const previous = past.pop();
      if (!previous) return false;
      future.push(tree);
      tree = previous;
      dirty = tree !== exportedTree;
      emit({ kind: 'history' });
      return true;
    },
    redo() {
      const next = future.pop();
      if (!next) return false;
      past.push(tree);
      tree = next;
      dirty = tree !== exportedTree;
      emit({ kind: 'history' });
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
