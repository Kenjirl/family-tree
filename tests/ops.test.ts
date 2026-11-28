import { describe, expect, it } from 'vitest';
import { ValidationError } from '../src/model/errors';
import {
  addPerson,
  addRelation,
  checkRelation,
  clearPositions,
  relationCountOf,
  removePerson,
  removeRelation,
  setPosition,
  setTitle,
  updatePerson,
} from '../src/model/ops';
import { buildTree, emptyTree, parent, sampleTree, sibling, spouse } from './helpers';

describe('persons', () => {
  it('adds a person with trimmed fields and drops empty optionals', () => {
    const tree = addPerson(emptyTree(), { id: 'a', name: '  Ani ', gender: 'P', birthDate: ' 1990 ', notes: '  ' });
    expect(tree.persons).toEqual([{ id: 'a', name: 'Ani', gender: 'P', birthDate: '1990' }]);
  });

  it('does not mutate the input tree', () => {
    const before = emptyTree();
    const snapshot = structuredClone(before);
    addPerson(before, { id: 'a', name: 'Ani', gender: 'P' });
    expect(before).toEqual(snapshot);
  });

  it('rejects empty names, duplicate ids, bad dates and death before birth', () => {
    const tree = buildTree([['a']]);
    expect(() => addPerson(tree, { id: 'b', name: ' ', gender: 'X' })).toThrow(ValidationError);
    expect(() => addPerson(tree, { id: 'a', name: 'A2', gender: 'X' })).toThrow(/sudah dipakai/);
    expect(() => addPerson(tree, { id: 'b', name: 'B', gender: 'X', birthDate: '12/1990' })).toThrow(/tidak valid/);
    expect(() => addPerson(tree, { id: 'b', name: 'B', gender: 'X', birthDate: '1990', deathDate: '1980' })).toThrow(
      /wafat/,
    );
  });

  it('updates and clears fields', () => {
    let tree = addPerson(emptyTree(), { id: 'a', name: 'Ani', gender: 'P', birthDate: '1990' });
    tree = updatePerson(tree, 'a', { name: 'Ani S', birthDate: '' });
    expect(tree.persons[0]).toEqual({ id: 'a', name: 'Ani S', gender: 'P' });
    expect(() => updatePerson(tree, 'zz', { name: 'x' })).toThrow(/tidak ditemukan/);
  });

  it('removes a person with their relations and position', () => {
    let tree = sampleTree();
    tree = setPosition(tree, 'p_ayah001', { x: 1, y: 2 });
    tree = setPosition(tree, 'p_anak001', { x: 3, y: 4 });
    expect(relationCountOf(tree, 'p_ayah001')).toBe(4);
    tree = removePerson(tree, 'p_ayah001');
    expect(tree.persons.some((p) => p.id === 'p_ayah001')).toBe(false);
    expect(tree.relations.some((r) => r.from === 'p_ayah001' || r.to === 'p_ayah001')).toBe(false);
    expect(tree.relations).toHaveLength(5);
    expect(tree.positions).toEqual({ p_anak001: { x: 3, y: 4 } });
  });
});

describe('relations', () => {
  it('orders spouse/sibling endpoints and drops inapplicable fields', () => {
    let tree = buildTree([['b'], ['a']]);
    tree = addRelation(tree, { id: 'r1', type: 'spouse', from: 'b', to: 'a', kind: 'adopted' });
    expect(tree.relations[0]).toEqual({ id: 'r1', type: 'spouse', from: 'a', to: 'b' });
  });

  it('rejects self relations, unknown persons and duplicates (in either order)', () => {
    const tree = buildTree([['a'], ['b']], [spouse('a', 'b')]);
    expect(() => addRelation(tree, { id: 'x', type: 'parent', from: 'a', to: 'a' })).toThrow(/dirinya sendiri/);
    expect(() => addRelation(tree, { id: 'x', type: 'parent', from: 'a', to: 'zz' })).toThrow(/tidak ditemukan/);
    expect(() => addRelation(tree, { id: 'x', type: 'spouse', from: 'b', to: 'a' })).toThrow(/sudah ada/);
    expect(() => addRelation(tree, { id: tree.relations[0]!.id, type: 'parent', from: 'a', to: 'b' })).toThrow(
      /ID relasi/,
    );
  });

  it('rejects parent cycles', () => {
    const tree = buildTree([['a'], ['b'], ['c']], [parent('a', 'b'), parent('b', 'c')]);
    expect(() => addRelation(tree, { id: 'x', type: 'parent', from: 'c', to: 'a' })).toThrow(/siklus/);
    expect(() => addRelation(tree, { id: 'x', type: 'parent', from: 'b', to: 'a' })).toThrow(/siklus/);
    expect(checkRelation(tree, { id: 'x', type: 'parent', from: 'a', to: 'c' })).toBeNull();
  });

  it('rejects a third biological parent but allows adopted/step parents', () => {
    const tree = buildTree([['m'], ['f'], ['x'], ['c']], [parent('m', 'c'), parent('f', 'c')]);
    expect(() => addRelation(tree, { id: 'x1', type: 'parent', from: 'x', to: 'c' })).toThrow(/2 orang tua kandung/);
    expect(() => addRelation(tree, { id: 'x1', type: 'parent', from: 'x', to: 'c', kind: 'biological' })).toThrow();
    const ok = addRelation(tree, { id: 'x1', type: 'parent', from: 'x', to: 'c', kind: 'step' });
    expect(ok.relations).toHaveLength(3);
  });

  it('rejects manual siblings who already share a parent', () => {
    const tree = buildTree([['p'], ['a'], ['b'], ['z']], [parent('p', 'a'), parent('p', 'b')]);
    expect(() => addRelation(tree, { id: 'x', type: 'sibling', from: 'a', to: 'b' })).toThrow(/sudah bersaudara/);
    expect(checkRelation(tree, { id: 'x', ...sibling('a', 'z') })).toBeNull();
  });

  it('removes a relation by id', () => {
    const tree = sampleTree();
    const out = removeRelation(tree, 'r_9');
    expect(out.relations.map((r) => r.id)).not.toContain('r_9');
    expect(() => removeRelation(out, 'r_9')).toThrow(ValidationError);
  });
});

describe('meta and positions', () => {
  it('sets the title', () => {
    expect(setTitle(emptyTree(), '  Keluarga  ').meta.title).toBe('Keluarga');
    expect(() => setTitle(emptyTree(), ' ')).toThrow(ValidationError);
  });

  it('sets and clears positions', () => {
    let tree = buildTree([['a']]);
    tree = setPosition(tree, 'a', { x: 10, y: 20 });
    expect(tree.positions).toEqual({ a: { x: 10, y: 20 } });
    expect(() => setPosition(tree, 'zz', { x: 0, y: 0 })).toThrow(ValidationError);
    expect(() => setPosition(tree, 'a', { x: NaN, y: 0 })).toThrow(ValidationError);
    expect(clearPositions(tree).positions).toBeUndefined();
  });
});
