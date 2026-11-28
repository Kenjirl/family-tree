import { isPartialDate } from '../model/dates';
import { newRelationId } from '../model/ids';
import { normalizeRelation, PARENT_KINDS, relationKey, SPOUSE_STATUSES } from '../model/rules';
import type { FamilyTree, Gender, Person, Position, Relation } from '../model/types';
import type { Issue, IssueLocation, ValidateOptions } from '../model/validate';
import {
  genderIn,
  normalizeHeader,
  parentKindIn,
  relationTypeIn,
  spouseStatusIn,
  type TableKind,
} from './columns';
import { CURRENT_FORMAT_VERSION } from './migrate';

export type Cell = string | number | boolean | Date | null | undefined;

export interface SourceTable {
  source: string;
  rows: Cell[][];
  firstRow: number;
}

export type SourceTables = Partial<Record<TableKind, SourceTable>>;

export interface NormalizeContext {
  fallbackTitle: string;
  now: string;
  appVersion: string;
}

export interface NormalizeResult {
  tree: FamilyTree;
  locations: NonNullable<ValidateOptions['locations']>;
  errors: Issue[];
  warnings: Issue[];
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0');

export function cellText(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return '';
    return `${pad(cell.getFullYear(), 4)}-${pad(cell.getMonth() + 1)}-${pad(cell.getDate())}`;
  }
  return String(cell).trim();
}

interface Columns {
  index: Map<string, number>;
  get(row: Cell[], name: string): string;
  has(name: string): boolean;
}

const HEADER_SEARCH_ROWS = 10;

function splitHeader(
  table: SourceTable,
  required: string[] = [],
): { columns: Columns; headerRow: number; rows: { cells: Cell[]; row: number }[] } | null {
  const firstNonEmpty = table.rows.findIndex((r) => r.some((c) => cellText(c) !== ''));
  if (firstNonEmpty < 0) return null;
  const hasRequired = (r: Cell[]) => {
    const names = new Set(r.map((c) => normalizeHeader(cellText(c))));
    return required.every((n) => names.has(n));
  };
  const found = required.length > 0 ? table.rows.slice(0, HEADER_SEARCH_ROWS).findIndex(hasRequired) : -1;
  const headerIndex = found >= 0 ? found : firstNonEmpty;
  const index = new Map<string, number>();
  table.rows[headerIndex]!.forEach((cell, i) => {
    const name = normalizeHeader(cellText(cell));
    if (name && !index.has(name)) index.set(name, i);
  });
  const columns: Columns = {
    index,
    has: (name) => index.has(name),
    get: (row, name) => {
      const i = index.get(name);
      return i === undefined ? '' : cellText(row[i]);
    },
  };
  const rows = table.rows
    .map((cells, i) => ({ cells, row: table.firstRow + i }))
    .slice(headerIndex + 1)
    .filter(({ cells }) => cells.some((c) => cellText(c) !== ''));
  return { columns, headerRow: table.firstRow + headerIndex, rows };
}

function requireColumns(
  table: SourceTable,
  parsed: { columns: Columns; headerRow: number },
  names: string[],
  errors: Issue[],
): boolean {
  const missing = names.filter((n) => !parsed.columns.has(n));
  for (const name of missing) {
    errors.push({
      code: 'column-missing',
      location: { source: table.source, row: parsed.headerRow },
      message: `Kolom "${name}" tidak ditemukan di header ${table.source}. Tambahkan kolom ini di baris judul kolom.`,
    });
  }
  return missing.length === 0;
}

// Lenient on purpose: unknown values are kept so validateTree can report them with a location.
export function normalizeTables(tables: SourceTables, ctx: NormalizeContext): NormalizeResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const locations: NormalizeResult['locations'] = { persons: [], relations: [], positions: {} };

  const meta = new Map<string, string>();
  if (tables.meta) {
    const parsed = splitHeader(tables.meta, ['kunci', 'nilai']);
    if (parsed) {
      for (const { cells } of parsed.rows) {
        const k = normalizeHeader(parsed.columns.get(cells, 'kunci'));
        if (k) meta.set(k, parsed.columns.get(cells, 'nilai'));
      }
    }
  }
  const metaLoc: IssueLocation = { source: tables.meta?.source ?? 'Meta' };
  const format = meta.get('format');
  if (format !== undefined && format !== 'silsilah') {
    errors.push({
      code: 'format-unknown',
      location: metaLoc,
      message: `Format "${format}" tidak dikenali. File ini bukan ekspor Silsilah; kunci format harus "silsilah".`,
    });
  }
  const versionText = meta.get('format_version');
  if (versionText !== undefined && versionText !== '') {
    const version = Number(versionText);
    if (!Number.isInteger(version) || version < 1) {
      errors.push({
        code: 'format-unknown',
        location: metaLoc,
        message: `format_version "${versionText}" tidak dikenali. Gunakan angka versi dari file ekspor asli.`,
      });
    } else if (version > CURRENT_FORMAT_VERSION) {
      errors.push({
        code: 'format-newer',
        location: metaLoc,
        message: `File dibuat dengan versi Silsilah yang lebih baru (format ${version}). Perbarui aplikasi untuk membukanya.`,
      });
    }
  }

  const persons: Person[] = [];
  const personsTable = tables.persons;
  const parsedPersons = personsTable ? splitHeader(personsTable, ['id', 'nama']) : null;
  if (!personsTable || !parsedPersons) {
    errors.push({
      code: 'table-missing',
      message:
        'Tidak ditemukan sheet/file "Orang" yang berisi data. Pastikan ada sheet Orang (XLSX) atau orang.csv dengan kolom id dan nama.',
    });
  } else if (requireColumns(personsTable, parsedPersons, ['id', 'nama'], errors)) {
    const { columns } = parsedPersons;
    for (const { cells, row } of parsedPersons.rows) {
      const person: Person = {
        id: columns.get(cells, 'id'),
        name: columns.get(cells, 'nama'),
        gender: genderIn(columns.get(cells, 'jenis_kelamin')) as Gender,
      };
      const birth = columns.get(cells, 'tanggal_lahir');
      const death = columns.get(cells, 'tanggal_wafat');
      const clan = columns.get(cells, 'marga');
      if (clan) person.clan = clan;
      const notes = columns.get(cells, 'catatan');
      if (birth) person.birthDate = birth;
      if (death) person.deathDate = death;
      if (notes) person.notes = notes;
      persons.push(person);
      locations.persons!.push({ source: personsTable.source, row });
    }
  }

  const relations: Relation[] = [];
  const relationsTable = tables.relations;
  const parsedRelations = relationsTable ? splitHeader(relationsTable, ['jenis', 'dari', 'ke']) : null;
  if (!relationsTable || !parsedRelations) {
    if (errors.length === 0) {
      warnings.push({
        code: 'table-missing',
        message: 'Tidak ditemukan sheet/file "Relasi"; orang diimpor tanpa relasi.',
      });
    }
  } else if (requireColumns(relationsTable, parsedRelations, ['jenis', 'dari', 'ke'], errors)) {
    const { columns } = parsedRelations;
    const usedIds = new Set<string>();
    const pending: Relation[] = [];
    for (const { cells, row } of parsedRelations.rows) {
      const type = relationTypeIn(columns.get(cells, 'jenis')) as Relation['type'];
      const relation: Relation = { id: columns.get(cells, 'id'), type, from: columns.get(cells, 'dari'), to: columns.get(cells, 'ke') };
      const detail = columns.get(cells, 'keterangan');
      if (type === 'parent') {
        const kind = parentKindIn(detail);
        if (kind !== undefined) relation.kind = kind as Relation['kind'];
      } else if (type === 'spouse') {
        const status = spouseStatusIn(detail);
        if (status !== undefined) relation.status = status as Relation['status'];
      }
      if (relation.id) usedIds.add(relation.id);
      pending.push(relation);
      locations.relations!.push({ source: relationsTable.source, row });
    }
    for (const relation of pending) {
      if (!relation.id) {
        relation.id = newRelationId(usedIds);
        usedIds.add(relation.id);
      }
      relations.push(relation);
    }
  }

  let positions: Record<string, Position> | undefined;
  const positionsTable = tables.positions;
  const parsedPositions = positionsTable ? splitHeader(positionsTable, ['id', 'x', 'y']) : null;
  if (positionsTable && parsedPositions && parsedPositions.columns.has('id')) {
    const { columns } = parsedPositions;
    positions = {};
    for (const { cells, row } of parsedPositions.rows) {
      const id = columns.get(cells, 'id');
      if (!id) continue;
      const num = (name: string) => {
        const i = columns.index.get(name);
        const cell = i === undefined ? undefined : cells[i];
        return typeof cell === 'number' ? cell : Number(cellText(cell).replace(',', '.'));
      };
      positions[id] = { x: num('x'), y: num('y') };
      locations.positions![id] = { source: positionsTable.source, row };
    }
  }

  const tree: FamilyTree = {
    format: 'silsilah',
    formatVersion: CURRENT_FORMAT_VERSION,
    meta: {
      title: meta.get('judul') || ctx.fallbackTitle,
      createdAt: meta.get('dibuat') || ctx.now,
      updatedAt: meta.get('diubah') || ctx.now,
      appVersion: meta.get('app_version') || ctx.appVersion,
    },
    persons,
    relations,
  };
  if (positions && Object.keys(positions).length > 0) tree.positions = positions;
  return { tree, locations, errors, warnings };
}

const DATE_LABEL = { birthDate: 'Tanggal lahir', deathDate: 'Tanggal wafat' } as const;

// Repairs what validation only warned about (bad gender/date, duplicates, stray positions).
export function cleanImportedTree(tree: FamilyTree): FamilyTree {
  const persons = tree.persons.map((p) => {
    const out: Person = { id: p.id.trim(), name: p.name.trim(), gender: (['L', 'P', 'X'] as const).includes(p.gender) ? p.gender : 'X' };
    const clan = p.clan?.trim().replace(/\s+/g, ' ');
    if (clan) out.clan = clan;
    const notes: string[] = p.notes?.trim() ? [p.notes.trim()] : [];
    for (const field of ['birthDate', 'deathDate'] as const) {
      const value = p[field]?.trim();
      if (!value) continue;
      if (isPartialDate(value)) out[field] = value;
      else notes.push(`${DATE_LABEL[field]} asli: ${value}`);
    }
    if (notes.length > 0) out.notes = notes.join('\n');
    return out;
  });
  const ids = new Set(persons.map((p) => p.id));

  const seen = new Set<string>();
  const relations: Relation[] = [];
  for (const raw of tree.relations) {
    const rel = normalizeRelation(raw);
    if (!ids.has(rel.from) || !ids.has(rel.to) || rel.from === rel.to) continue;
    if (rel.kind !== undefined && (!PARENT_KINDS.includes(rel.kind) || rel.kind === 'biological')) delete rel.kind;
    if (rel.status !== undefined && (!SPOUSE_STATUSES.includes(rel.status) || rel.status === 'married')) delete rel.status;
    const key = relationKey(rel);
    if (seen.has(key)) continue;
    seen.add(key);
    relations.push(rel);
  }

  const out: FamilyTree = { ...tree, persons, relations };
  delete out.positions;
  const positions = Object.entries(tree.positions ?? {}).filter(
    ([id, p]) => ids.has(id) && Number.isFinite(p?.x) && Number.isFinite(p?.y),
  );
  if (positions.length > 0) out.positions = Object.fromEntries(positions.map(([id, p]) => [id, { x: p.x, y: p.y }]));
  return out;
}
