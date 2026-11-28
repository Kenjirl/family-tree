import { comparePartialDates, isPartialDate } from './dates';
import { ValidationError } from './errors';
import {
  biologicalParentIdsOf,
  isAncestor,
  normalizeRelation,
  PARENT_KINDS,
  parentKind,
  personName,
  RELATION_TYPES,
  relationKey,
  sharesParent,
  SPOUSE_STATUSES,
  treeLookup,
} from './rules';
import type { FamilyTree, Gender, Person, Position, Relation } from './types';
import { t } from '../i18n';

export type Op = (tree: FamilyTree) => FamilyTree;

const GENDERS: readonly Gender[] = ['L', 'P', 'X'];

export function createEmptyTree(opts: { title?: string; now: string; appVersion: string }): FamilyTree {
  return {
    format: 'silsilah',
    formatVersion: 2,
    meta: {
      title: opts.title ?? t('tree.untitled'),
      createdAt: opts.now,
      updatedAt: opts.now,
      appVersion: opts.appVersion,
    },
    persons: [],
    relations: [],
  };
}

export function setTitle(tree: FamilyTree, title: string): FamilyTree {
  const trimmed = title.trim();
  if (!trimmed) throw new ValidationError(t('err.titleEmpty'));
  return { ...tree, meta: { ...tree.meta, title: trimmed } };
}

function cleanPerson(person: Person): Person {
  const name = person.name.trim();
  if (!name) throw new ValidationError(t('err.nameEmpty'));
  if (!GENDERS.includes(person.gender)) {
    throw new ValidationError(t('err.gender'));
  }
  const out: Person = { id: person.id, name, gender: person.gender };
  for (const field of ['birthDate', 'deathDate'] as const) {
    const value = person[field]?.trim();
    if (!value) continue;
    if (!isPartialDate(value)) {
      const label = t(field === 'birthDate' ? 'field.birthDate' : 'field.deathDate');
      throw new ValidationError(t('err.dateInvalid', { label, value }));
    }
    out[field] = value;
  }
  if (out.birthDate && out.deathDate && comparePartialDates(out.deathDate, out.birthDate) < 0) {
    throw new ValidationError(t('err.deathBeforeBirth'));
  }
  const clan = person.clan?.trim().replace(/\s+/g, ' ');
  if (clan) out.clan = clan;
  const notes = person.notes?.trim();
  if (notes) out.notes = notes;
  return out;
}

export function addPerson(tree: FamilyTree, person: Person): FamilyTree {
  if (!person.id.trim()) throw new ValidationError(t('err.personIdEmpty'));
  if (treeLookup(tree).personIds.has(person.id)) {
    throw new ValidationError(t('err.personIdTaken', { id: person.id }));
  }
  return { ...tree, persons: [...tree.persons, cleanPerson(person)] };
}

export type PersonPatch = Partial<Omit<Person, 'id'>>;

export function updatePerson(tree: FamilyTree, id: string, patch: PersonPatch): FamilyTree {
  const index = tree.persons.findIndex((p) => p.id === id);
  const current = tree.persons[index];
  if (!current) throw new ValidationError(t('err.personNotFound', { id }));
  const merged: Person = { ...current, ...patch, id };
  const persons = tree.persons.slice();
  persons[index] = cleanPerson(merged);
  return { ...tree, persons };
}

export function removePerson(tree: FamilyTree, id: string): FamilyTree {
  if (!tree.persons.some((p) => p.id === id)) {
    throw new ValidationError(t('err.personNotFound', { id }));
  }
  const out: FamilyTree = {
    ...tree,
    persons: tree.persons.filter((p) => p.id !== id),
    relations: tree.relations.filter((r) => r.from !== id && r.to !== id),
  };
  if (tree.positions) {
    const { [id]: _removed, ...rest } = tree.positions;
    out.positions = rest;
  }
  return out;
}

export function relationCountOf(tree: FamilyTree, id: string): number {
  return tree.relations.filter((r) => r.from === id || r.to === id).length;
}

export function checkRelation(tree: FamilyTree, input: Relation): string | null {
  if (!RELATION_TYPES.includes(input.type)) return t('err.relationType', { type: input.type });
  const rel = normalizeRelation(input);
  for (const id of [rel.from, rel.to]) {
    if (!treeLookup(tree).personIds.has(id)) return t('err.personNotFound', { id });
  }
  if (rel.from === rel.to) return t('err.selfRelation');
  if (rel.kind !== undefined && !PARENT_KINDS.includes(rel.kind)) {
    return t('err.parentKind', { kind: String(rel.kind) });
  }
  if (rel.status !== undefined && !SPOUSE_STATUSES.includes(rel.status)) {
    return t('err.spouseStatus', { status: String(rel.status) });
  }

  const name = (id: string) => personName(tree, id);
  const key = relationKey(rel);
  if (treeLookup(tree).relationKeys.has(key)) {
    return t('err.duplicateRelation');
  }

  switch (rel.type) {
    case 'parent':
      if (isAncestor(tree, rel.to, rel.from)) {
        return t('err.cycle', { parent: name(rel.from), child: name(rel.to) });
      }
      if (parentKind(rel) === 'biological' && biologicalParentIdsOf(tree, rel.to).length >= 2) {
        return t('err.tooManyBiological', { name: name(rel.to) });
      }
      return null;
    case 'sibling':
      if (sharesParent(tree, rel.from, rel.to)) {
        return t('err.alreadySiblings', { a: name(rel.from), b: name(rel.to) });
      }
      return null;
    case 'spouse':
      return null;
  }
}

export function addRelation(tree: FamilyTree, relation: Relation): FamilyTree {
  if (!relation.id.trim()) throw new ValidationError(t('err.relationIdEmpty'));
  if (treeLookup(tree).relationIds.has(relation.id)) {
    throw new ValidationError(t('err.relationIdTaken', { id: relation.id }));
  }
  const error = checkRelation(tree, relation);
  if (error) throw new ValidationError(error);
  return { ...tree, relations: [...tree.relations, normalizeRelation(relation)] };
}

export type RelationPatch = Partial<Pick<Relation, 'kind' | 'status'>>;

export function updateRelation(tree: FamilyTree, id: string, patch: RelationPatch): FamilyTree {
  const index = tree.relations.findIndex((r) => r.id === id);
  const current = tree.relations[index];
  if (!current) throw new ValidationError(t('err.relationNotFound', { id }));
  const next = normalizeRelation({ ...current, ...patch });
  const without: FamilyTree = { ...tree, relations: tree.relations.filter((r) => r.id !== id) };
  const error = checkRelation(without, next);
  if (error) throw new ValidationError(error);
  const relations = tree.relations.slice();
  relations[index] = next;
  return { ...tree, relations };
}

export function removeRelation(tree: FamilyTree, id: string): FamilyTree {
  if (!tree.relations.some((r) => r.id === id)) {
    throw new ValidationError(t('err.relationNotFound', { id }));
  }
  return { ...tree, relations: tree.relations.filter((r) => r.id !== id) };
}

export function setPosition(tree: FamilyTree, id: string, position: Position): FamilyTree {
  if (!tree.persons.some((p) => p.id === id)) {
    throw new ValidationError(t('err.personNotFound', { id }));
  }
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    throw new ValidationError(t('err.position'));
  }
  return { ...tree, positions: { ...tree.positions, [id]: { x: position.x, y: position.y } } };
}

export function setPositions(tree: FamilyTree, positions: Record<string, Position>): FamilyTree {
  const entries = Object.entries(positions);
  if (entries.length === 0) return tree;
  const next = { ...tree.positions };
  for (const [id, position] of entries) {
    if (!tree.persons.some((p) => p.id === id)) {
      throw new ValidationError(t('err.personNotFound', { id }));
    }
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      throw new ValidationError(t('err.position'));
    }
    next[id] = { x: position.x, y: position.y };
  }
  return { ...tree, positions: next };
}

export function clearPositions(tree: FamilyTree): FamilyTree {
  if (!tree.positions) return tree;
  const { positions: _removed, ...rest } = tree;
  return rest;
}
