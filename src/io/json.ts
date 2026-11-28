import { newRelationId } from '../model/ids';
import type { FamilyTree, Person, Position, Relation } from '../model/types';
import type { Issue } from '../model/validate';
import { CURRENT_FORMAT_VERSION, FormatError, migrate } from './migrate';
import type { NormalizeResult } from './normalize';

export function exportJson(tree: FamilyTree): string {
  return `${JSON.stringify(tree, null, 2)}\n`;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

const optional = (value: unknown): string | undefined => text(value) || undefined;

export function parseJsonTree(content: string, source: string): NormalizeResult {
  const errors: Issue[] = [];
  const fail = (code: Issue['code'], message: string): NormalizeResult => ({
    tree: { format: 'silsilah', formatVersion: CURRENT_FORMAT_VERSION, meta: { title: '', createdAt: '', updatedAt: '', appVersion: '' }, persons: [], relations: [] },
    locations: {},
    errors: [...errors, { code, location: { source }, message }],
    warnings: [],
  });

  let raw: unknown;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    return fail('file-unreadable', 'File JSON rusak atau tidak lengkap sehingga tidak dapat dibaca.');
  }
  let data: Record<string, unknown>;
  try {
    data = migrate(raw);
  } catch (error) {
    if (error instanceof FormatError) return fail(error.code, error.message);
    throw error;
  }
  if (!Array.isArray(data.persons)) return fail('table-missing', 'Data "persons" tidak ditemukan di file JSON.');

  const meta = (typeof data.meta === 'object' && data.meta !== null ? data.meta : {}) as Record<string, unknown>;
  const persons: Person[] = (data.persons as unknown[]).map((p) => {
    const o = (typeof p === 'object' && p !== null ? p : {}) as Record<string, unknown>;
    const person: Person = { id: text(o.id), name: text(o.name), gender: (text(o.gender).toUpperCase() || 'X') as Person['gender'] };
    const birth = optional(o.birthDate);
    const death = optional(o.deathDate);
    const clan = optional(o.clan);
    if (clan) person.clan = clan;
    const notes = optional(o.notes);
    if (birth) person.birthDate = birth;
    if (death) person.deathDate = death;
    if (notes) person.notes = notes;
    return person;
  });
  const rawRelations = (Array.isArray(data.relations) ? data.relations : []).map(
    (r: unknown) => (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>,
  );
  const usedIds = new Set(rawRelations.map((o) => text(o.id)).filter(Boolean));
  const relations: Relation[] = rawRelations.map((o) => {
    let id = text(o.id);
    if (!id) {
      id = newRelationId(usedIds);
      usedIds.add(id);
    }
    const relation: Relation = {
      id,
      type: text(o.type) as Relation['type'],
      from: text(o.from),
      to: text(o.to),
    };
    if (o.kind !== undefined) relation.kind = text(o.kind) as Relation['kind'];
    if (o.status !== undefined) relation.status = text(o.status) as Relation['status'];
    return relation;
  });

  const tree: FamilyTree = {
    format: 'silsilah',
    formatVersion: CURRENT_FORMAT_VERSION,
    meta: {
      title: text(meta.title),
      createdAt: text(meta.createdAt),
      updatedAt: text(meta.updatedAt),
      appVersion: text(meta.appVersion),
    },
    persons,
    relations,
  };
  if (typeof data.positions === 'object' && data.positions !== null) {
    tree.positions = data.positions as Record<string, Position>;
  }

  const personsSource = `${source} (persons)`;
  const relationsSource = `${source} (relations)`;
  return {
    tree,
    locations: {
      persons: persons.map((_, i) => ({ source: personsSource, row: i + 1 })),
      relations: relations.map((_, i) => ({ source: relationsSource, row: i + 1 })),
      positions: Object.fromEntries(Object.keys(tree.positions ?? {}).map((id) => [id, { source: `${source} (positions)` }])),
    },
    errors,
    warnings: [],
  };
}
