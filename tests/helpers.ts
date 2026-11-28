import sample from '../public/samples/contoh-keluarga.json';
import { addPerson, addRelation, createEmptyTree } from '../src/model/ops';
import type { FamilyTree, Gender, Relation } from '../src/model/types';

export function sampleTree(): FamilyTree {
  return structuredClone(sample) as FamilyTree;
}

export function emptyTree(): FamilyTree {
  return createEmptyTree({ now: '2026-01-01T00:00:00Z', appVersion: 'test' });
}

let relCounter = 0;

export function buildTree(
  persons: [id: string, gender?: Gender, birthDate?: string][],
  relations: Omit<Relation, 'id'>[] = [],
): FamilyTree {
  let tree = emptyTree();
  for (const [id, gender = 'X', birthDate] of persons) {
    tree = addPerson(tree, { id, name: id, gender, ...(birthDate ? { birthDate } : {}) });
  }
  for (const r of relations) tree = addRelation(tree, { id: `r${++relCounter}`, ...r });
  return tree;
}

export const parent = (from: string, to: string, kind?: Relation['kind']): Omit<Relation, 'id'> => ({
  type: 'parent',
  from,
  to,
  ...(kind ? { kind } : {}),
});
export const spouse = (from: string, to: string): Omit<Relation, 'id'> => ({ type: 'spouse', from, to });
export const sibling = (from: string, to: string): Omit<Relation, 'id'> => ({ type: 'sibling', from, to });
