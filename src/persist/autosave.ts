import type { Store } from '../model/store';
import type { FamilyTree } from '../model/types';
import { validateTree } from '../model/validate';
import { migrate } from '../io/migrate';

export const AUTOSAVE_KEY = 'silsilah:autosave';
export const AUTOSAVE_DELAY_MS = 500;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

interface Envelope {
  kind: 'silsilah-autosave';
  version: 1;
  savedAt: string;
  dirtySinceExport: boolean;
  tree: FamilyTree;
}

export interface AutosaveSnapshot {
  tree: FamilyTree;
  dirtySinceExport: boolean;
  savedAt: string;
}

export function serializeAutosave(snapshot: AutosaveSnapshot): string {
  const envelope: Envelope = {
    kind: 'silsilah-autosave',
    version: 1,
    savedAt: snapshot.savedAt,
    dirtySinceExport: snapshot.dirtySinceExport,
    tree: snapshot.tree,
  };
  return JSON.stringify(envelope);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseAutosave(raw: string | null): AutosaveSnapshot | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || data.kind !== 'silsilah-autosave' || data.version !== 1) return null;
  let tree: unknown;
  try {
    tree = migrate(data.tree);
  } catch {
    return null;
  }
  if (
    !isObject(tree) ||
    !isObject(tree.meta) ||
    !Array.isArray(tree.persons) ||
    !Array.isArray(tree.relations)
  ) {
    return null;
  }
  const familyTree = tree as unknown as FamilyTree;
  if (validateTree(familyTree).errors.length > 0) return null;
  return {
    tree: familyTree,
    dirtySinceExport: data.dirtySinceExport === true,
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : familyTree.meta.updatedAt,
  };
}

export function loadAutosave(storage: StorageLike | undefined): AutosaveSnapshot | null {
  try {
    return parseAutosave(storage?.getItem(AUTOSAVE_KEY) ?? null);
  } catch {
    return null;
  }
}

export interface AutosaveOptions {
  storage: StorageLike | undefined;
  delayMs?: number;
  now?: () => string;
  onStatus?: (ok: boolean) => void;
}

export interface Autosave {
  flush(): void;
  stop(): void;
}

export function startAutosave(store: Store, options: AutosaveOptions): Autosave {
  const delay = options.delayMs ?? AUTOSAVE_DELAY_MS;
  const now = options.now ?? (() => new Date().toISOString());
  let timer: ReturnType<typeof setTimeout> | undefined;

  const write = () => {
    timer = undefined;
    let ok = true;
    try {
      if (!options.storage) throw new Error('localStorage unavailable');
      options.storage.setItem(
        AUTOSAVE_KEY,
        serializeAutosave({ tree: store.tree, dirtySinceExport: store.dirtySinceExport, savedAt: now() }),
      );
    } catch {
      ok = false;
    }
    options.onStatus?.(ok);
  };

  const unsubscribe = store.subscribe(() => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(write, delay);
  });

  return {
    flush() {
      if (timer === undefined) return;
      clearTimeout(timer);
      write();
    },
    stop() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      unsubscribe();
    },
  };
}
