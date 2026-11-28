import { normalizeRelation } from '../model/rules';
import type { FamilyTree } from '../model/types';
import { HEADERS, PARENT_KIND_OUT, RELATION_TYPE_OUT, SPOUSE_STATUS_OUT, type TableKind } from './columns';
import { CURRENT_FORMAT_VERSION } from './migrate';

export type OutCell = string | number;
export type OutTables = Partial<Record<TableKind, OutCell[][]>>;

export function treeToTables(tree: FamilyTree): OutTables {
  const persons: OutCell[][] = [
    [...HEADERS.persons],
    ...tree.persons.map((p) => [p.id, p.name, p.clan ?? '', p.gender, p.birthDate ?? '', p.deathDate ?? '', p.notes ?? '']),
  ];

  const relations: OutCell[][] = [
    [...HEADERS.relations],
    ...tree.relations.map((raw) => {
      const r = normalizeRelation(raw);
      const detail =
        r.type === 'parent'
          ? PARENT_KIND_OUT[r.kind ?? 'biological']
          : r.type === 'spouse'
            ? SPOUSE_STATUS_OUT[r.status ?? 'married']
            : '';
      return [r.id, RELATION_TYPE_OUT[r.type], r.from, r.to, detail];
    }),
  ];

  const meta: OutCell[][] = [
    [...HEADERS.meta],
    ['format', 'silsilah'],
    ['format_version', String(CURRENT_FORMAT_VERSION)],
    ['judul', tree.meta.title],
    ['dibuat', tree.meta.createdAt],
    ['diubah', tree.meta.updatedAt],
    ['app_version', tree.meta.appVersion],
  ];

  const out: OutTables = { persons, relations, meta };
  const positions = Object.entries(tree.positions ?? {});
  if (positions.length > 0) {
    out.positions = [[...HEADERS.positions], ...positions.map(([id, p]) => [id, p.x, p.y])];
  }
  return out;
}
