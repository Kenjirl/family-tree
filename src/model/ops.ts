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

export type Op = (tree: FamilyTree) => FamilyTree;

const GENDERS: readonly Gender[] = ['L', 'P', 'X'];

export function createEmptyTree(opts: { title?: string; now: string; appVersion: string }): FamilyTree {
  return {
    format: 'silsilah',
    formatVersion: 2,
    meta: {
      title: opts.title ?? 'Pohon tanpa judul',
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
  if (!trimmed) throw new ValidationError('Judul pohon tidak boleh kosong.');
  return { ...tree, meta: { ...tree.meta, title: trimmed } };
}

function cleanPerson(person: Person): Person {
  const name = person.name.trim();
  if (!name) throw new ValidationError('Nama tidak boleh kosong.');
  if (!GENDERS.includes(person.gender)) {
    throw new ValidationError('Jenis kelamin harus L, P, atau X.');
  }
  const out: Person = { id: person.id, name, gender: person.gender };
  for (const field of ['birthDate', 'deathDate'] as const) {
    const value = person[field]?.trim();
    if (!value) continue;
    if (!isPartialDate(value)) {
      const label = field === 'birthDate' ? 'Tanggal lahir' : 'Tanggal wafat';
      throw new ValidationError(`${label} "${value}" tidak valid. Gunakan format YYYY, YYYY-MM, atau YYYY-MM-DD.`);
    }
    out[field] = value;
  }
  if (out.birthDate && out.deathDate && comparePartialDates(out.deathDate, out.birthDate) < 0) {
    throw new ValidationError('Tanggal wafat tidak boleh sebelum tanggal lahir.');
  }
  const clan = person.clan?.trim().replace(/\s+/g, ' ');
  if (clan) out.clan = clan;
  const notes = person.notes?.trim();
  if (notes) out.notes = notes;
  return out;
}

export function addPerson(tree: FamilyTree, person: Person): FamilyTree {
  if (!person.id.trim()) throw new ValidationError('ID orang tidak boleh kosong.');
  if (treeLookup(tree).personIds.has(person.id)) {
    throw new ValidationError(`ID orang "${person.id}" sudah dipakai.`);
  }
  return { ...tree, persons: [...tree.persons, cleanPerson(person)] };
}

export type PersonPatch = Partial<Omit<Person, 'id'>>;

export function updatePerson(tree: FamilyTree, id: string, patch: PersonPatch): FamilyTree {
  const index = tree.persons.findIndex((p) => p.id === id);
  const current = tree.persons[index];
  if (!current) throw new ValidationError(`Orang dengan ID "${id}" tidak ditemukan.`);
  const merged: Person = { ...current, ...patch, id };
  const persons = tree.persons.slice();
  persons[index] = cleanPerson(merged);
  return { ...tree, persons };
}

export function removePerson(tree: FamilyTree, id: string): FamilyTree {
  if (!tree.persons.some((p) => p.id === id)) {
    throw new ValidationError(`Orang dengan ID "${id}" tidak ditemukan.`);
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
  if (!RELATION_TYPES.includes(input.type)) return `Jenis relasi "${input.type}" tidak dikenal.`;
  const rel = normalizeRelation(input);
  for (const id of [rel.from, rel.to]) {
    if (!treeLookup(tree).personIds.has(id)) return `Orang dengan ID "${id}" tidak ditemukan.`;
  }
  if (rel.from === rel.to) return 'Seseorang tidak bisa berelasi dengan dirinya sendiri.';
  if (rel.kind !== undefined && !PARENT_KINDS.includes(rel.kind)) {
    return `Keterangan orang tua "${rel.kind}" tidak dikenal.`;
  }
  if (rel.status !== undefined && !SPOUSE_STATUSES.includes(rel.status)) {
    return `Status pasangan "${rel.status}" tidak dikenal.`;
  }

  const name = (id: string) => personName(tree, id);
  const key = relationKey(rel);
  if (treeLookup(tree).relationKeys.has(key)) {
    return 'Relasi ini sudah ada.';
  }

  switch (rel.type) {
    case 'parent':
      if (isAncestor(tree, rel.to, rel.from)) {
        return `${name(rel.from)} tidak bisa menjadi orang tua ${name(rel.to)} karena ${name(rel.to)} adalah leluhur ${name(rel.from)} (akan membuat siklus).`;
      }
      if (parentKind(rel) === 'biological' && biologicalParentIdsOf(tree, rel.to).length >= 2) {
        return `${name(rel.to)} sudah punya 2 orang tua kandung. Pilih keterangan "angkat" atau "tiri", atau hapus salah satu orang tua.`;
      }
      return null;
    case 'sibling':
      if (sharesParent(tree, rel.from, rel.to)) {
        return `${name(rel.from)} dan ${name(rel.to)} sudah bersaudara lewat orang tua yang sama.`;
      }
      return null;
    case 'spouse':
      return null;
  }
}

export function addRelation(tree: FamilyTree, relation: Relation): FamilyTree {
  if (!relation.id.trim()) throw new ValidationError('ID relasi tidak boleh kosong.');
  if (treeLookup(tree).relationIds.has(relation.id)) {
    throw new ValidationError(`ID relasi "${relation.id}" sudah dipakai.`);
  }
  const error = checkRelation(tree, relation);
  if (error) throw new ValidationError(error);
  return { ...tree, relations: [...tree.relations, normalizeRelation(relation)] };
}

export type RelationPatch = Partial<Pick<Relation, 'kind' | 'status'>>;

export function updateRelation(tree: FamilyTree, id: string, patch: RelationPatch): FamilyTree {
  const index = tree.relations.findIndex((r) => r.id === id);
  const current = tree.relations[index];
  if (!current) throw new ValidationError(`Relasi dengan ID "${id}" tidak ditemukan.`);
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
    throw new ValidationError(`Relasi dengan ID "${id}" tidak ditemukan.`);
  }
  return { ...tree, relations: tree.relations.filter((r) => r.id !== id) };
}

export function setPosition(tree: FamilyTree, id: string, position: Position): FamilyTree {
  if (!tree.persons.some((p) => p.id === id)) {
    throw new ValidationError(`Orang dengan ID "${id}" tidak ditemukan.`);
  }
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    throw new ValidationError('Posisi tidak valid.');
  }
  return { ...tree, positions: { ...tree.positions, [id]: { x: position.x, y: position.y } } };
}

export function setPositions(tree: FamilyTree, positions: Record<string, Position>): FamilyTree {
  const entries = Object.entries(positions);
  if (entries.length === 0) return tree;
  const next = { ...tree.positions };
  for (const [id, position] of entries) {
    if (!tree.persons.some((p) => p.id === id)) {
      throw new ValidationError(`Orang dengan ID "${id}" tidak ditemukan.`);
    }
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      throw new ValidationError('Posisi tidak valid.');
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
