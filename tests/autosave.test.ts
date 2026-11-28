import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addPerson } from '../src/model/ops';
import { createStore } from '../src/model/store';
import {
  AUTOSAVE_KEY,
  loadAutosave,
  parseAutosave,
  serializeAutosave,
  startAutosave,
  type StorageLike,
} from '../src/persist/autosave';
import { installUnloadGuard } from '../src/persist/unloadGuard';
import { emptyTree, sampleTree } from './helpers';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('autosave serialization', () => {
  it('round-trips tree, dirty flag and time', () => {
    const snapshot = { tree: sampleTree(), dirtySinceExport: true, savedAt: '2026-11-26T10:00:00Z' };
    expect(parseAutosave(serializeAutosave(snapshot))).toEqual(snapshot);
  });

  it('returns null for missing, corrupt or invalid data', () => {
    expect(parseAutosave(null)).toBeNull();
    expect(parseAutosave('{not json')).toBeNull();
    expect(parseAutosave(JSON.stringify({ kind: 'other' }))).toBeNull();
    const bad = sampleTree();
    bad.relations.push({ id: 'x', type: 'parent', from: 'p_anak001', to: 'p_kakek01' });
    expect(parseAutosave(serializeAutosave({ tree: bad, dirtySinceExport: false, savedAt: '' }))).toBeNull();
  });

  it('treats a throwing storage as no autosave', () => {
    const storage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
    };
    expect(loadAutosave(storage)).toBeNull();
    expect(loadAutosave(undefined)).toBeNull();
  });
});

describe('startAutosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('writes nothing until the first change, then debounces', () => {
    const storage = memoryStorage();
    const store = createStore(emptyTree());
    const autosave = startAutosave(store, { storage, delayMs: 500, now: () => 'T' });
    vi.advanceTimersByTime(1000);
    expect(storage.data.has(AUTOSAVE_KEY)).toBe(false);

    store.apply((t) => addPerson(t, { id: 'a', name: 'Ani', gender: 'P' }));
    vi.advanceTimersByTime(300);
    store.apply((t) => addPerson(t, { id: 'b', name: 'Budi', gender: 'L' }));
    vi.advanceTimersByTime(300);
    expect(storage.data.has(AUTOSAVE_KEY)).toBe(false);
    vi.advanceTimersByTime(300);

    const saved = loadAutosave(storage)!;
    expect(saved.tree.persons.map((p) => p.id)).toEqual(['a', 'b']);
    expect(saved.dirtySinceExport).toBe(true);
    autosave.stop();
  });

  it('flush writes a pending save immediately', () => {
    const storage = memoryStorage();
    const store = createStore(emptyTree());
    const autosave = startAutosave(store, { storage });
    store.apply((t) => addPerson(t, { id: 'a', name: 'Ani', gender: 'P' }));
    autosave.flush();
    expect(loadAutosave(storage)?.tree.persons).toHaveLength(1);
    autosave.stop();
  });

  it('reports failures (quota, privacy mode) and recovers', () => {
    let fail = true;
    const inner = memoryStorage();
    const storage: StorageLike = {
      getItem: inner.getItem,
      setItem: (k, v) => {
        if (fail) throw new Error('QuotaExceededError');
        inner.setItem(k, v);
      },
    };
    const onStatus = vi.fn();
    const store = createStore(emptyTree());
    startAutosave(store, { storage, onStatus });
    store.apply((t) => addPerson(t, { id: 'a', name: 'Ani', gender: 'P' }));
    vi.runAllTimers();
    expect(onStatus).toHaveBeenLastCalledWith(false);
    fail = false;
    store.apply((t) => addPerson(t, { id: 'b', name: 'Budi', gender: 'L' }));
    vi.runAllTimers();
    expect(onStatus).toHaveBeenLastCalledWith(true);
  });

  it('a restored dirty flag survives the next save', () => {
    const storage = memoryStorage();
    const store = createStore(sampleTree(), { dirty: true });
    startAutosave(store, { storage });
    store.markExported();
    vi.runAllTimers();
    expect(loadAutosave(storage)?.dirtySinceExport).toBe(false);
  });
});

describe('unload guard', () => {
  function fakeWindow() {
    let handler: ((e: BeforeUnloadEvent) => void) | undefined;
    return {
      addEventListener: (_: string, h: (e: BeforeUnloadEvent) => void) => (handler = h),
      removeEventListener: () => (handler = undefined),
      fire() {
        const event = { preventDefault: vi.fn(), returnValue: undefined as unknown } as unknown as BeforeUnloadEvent;
        handler?.(event);
        return event;
      },
    };
  }

  it('warns only while dirty', () => {
    const win = fakeWindow();
    const store = createStore(emptyTree());
    installUnloadGuard(store, win as unknown as Window);
    expect(win.fire().preventDefault).not.toHaveBeenCalled();
    store.apply((t) => addPerson(t, { id: 'a', name: 'Ani', gender: 'P' }));
    expect(win.fire().preventDefault).toHaveBeenCalled();
    store.markExported();
    expect(win.fire().preventDefault).not.toHaveBeenCalled();
  });
});
