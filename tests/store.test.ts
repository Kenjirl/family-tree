import { describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../src/model/errors';
import { addPerson, setTitle } from '../src/model/ops';
import { createStore } from '../src/model/store';
import { emptyTree } from './helpers';
import type { FamilyTree } from '../src/model/types';

describe('store', () => {
  const now = () => '2026-11-26T10:00:00Z';

  it('applies ops, updates updatedAt, sets dirty and notifies', () => {
    const store = createStore(emptyTree(), { now });
    const listener = vi.fn();
    store.subscribe(listener);
    store.apply((t) => addPerson(t, { id: 'a', name: 'Ani', gender: 'P' }));
    expect(store.tree.persons).toHaveLength(1);
    expect(store.tree.meta.updatedAt).toBe('2026-11-26T10:00:00Z');
    expect(store.dirtySinceExport).toBe(true);
    expect(listener).toHaveBeenCalledWith(store.tree, { kind: 'apply' });
  });

  it('leaves state untouched when an op throws', () => {
    const store = createStore(emptyTree(), { now });
    const before = store.tree;
    expect(() => store.apply((t) => setTitle(t, ''))).toThrow(ValidationError);
    expect(store.tree).toBe(before);
    expect(store.dirtySinceExport).toBe(false);
  });

  it('ignores no-op results', () => {
    const store = createStore(emptyTree(), { now });
    store.apply((t) => t);
    expect(store.dirtySinceExport).toBe(false);
  });

  it('markExported and replace reset dirty', () => {
    const store = createStore(emptyTree(), { now, dirty: true });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.markExported();
    expect(store.dirtySinceExport).toBe(false);
    expect(listener).toHaveBeenLastCalledWith(store.tree, { kind: 'exported' });
    store.apply((t) => setTitle(t, 'X'));
    store.replace(emptyTree());
    expect(store.dirtySinceExport).toBe(false);
    unsubscribe();
    store.apply((t) => setTitle(t, 'Y'));
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe('store history (undo/redo, §7.5)', () => {
  const add = (id: string) => (t: FamilyTree) => addPerson(t, { id, name: id, gender: 'X' });
  const ids = (store: ReturnType<typeof createStore>) => store.tree.persons.map((p) => p.id);

  it('undoes and redoes changes; a new change clears redo', () => {
    const store = createStore(emptyTree());
    store.apply(add('a'));
    store.apply(add('b'));
    expect(store.undo()).toBe(true);
    expect(ids(store)).toEqual(['a']);
    expect(store.canRedo).toBe(true);
    expect(store.redo()).toBe(true);
    expect(ids(store)).toEqual(['a', 'b']);
    store.undo();
    store.apply(add('c'));
    expect(store.canRedo).toBe(false);
    expect(ids(store)).toEqual(['a', 'c']);
  });

  it('emits a history change and returns false when there is nothing to undo', () => {
    const store = createStore(emptyTree());
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.undo()).toBe(false);
    store.apply(add('a'));
    store.undo();
    expect(listener).toHaveBeenLastCalledWith(store.tree, { kind: 'history' });
  });

  it('keeps at most the history limit', () => {
    const store = createStore(emptyTree(), { historyLimit: 3 });
    for (const id of ['a', 'b', 'c', 'd', 'e']) store.apply(add(id));
    let steps = 0;
    while (store.undo()) steps++;
    expect(steps).toBe(3);
    expect(ids(store)).toEqual(['a', 'b']);
  });

  it('dirty follows the exported snapshot', () => {
    const store = createStore(emptyTree());
    store.apply(add('a'));
    store.markExported();
    store.apply(add('b'));
    expect(store.dirtySinceExport).toBe(true);
    store.undo();
    expect(store.dirtySinceExport).toBe(false);
    store.undo();
    expect(store.dirtySinceExport).toBe(true);
  });

  it('replace starts a fresh history', () => {
    const store = createStore(emptyTree());
    store.apply(add('a'));
    store.replace(emptyTree());
    expect(store.canUndo).toBe(false);
    expect(store.dirtySinceExport).toBe(false);
  });
});
