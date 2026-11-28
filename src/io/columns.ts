import type { Gender, ParentKind, RelationType, SpouseStatus } from '../model/types';

export type TableKind = 'persons' | 'relations' | 'meta' | 'positions';

export const SHEET_NAMES: Record<TableKind, string> = {
  persons: 'Orang',
  relations: 'Relasi',
  meta: 'Meta',
  positions: 'Posisi',
};

export const CSV_NAMES: Record<TableKind, string> = {
  persons: 'orang.csv',
  relations: 'relasi.csv',
  meta: 'meta.csv',
  positions: 'posisi.csv',
};

export const HEADERS = {
  persons: ['id', 'nama', 'marga', 'jenis_kelamin', 'tanggal_lahir', 'tanggal_wafat', 'catatan'],
  relations: ['id', 'jenis', 'dari', 'ke', 'keterangan'],
  meta: ['kunci', 'nilai'],
  positions: ['id', 'x', 'y'],
} as const satisfies Record<TableKind, readonly string[]>;

export type PersonColumn = (typeof HEADERS.persons)[number];
export type RelationColumn = (typeof HEADERS.relations)[number];

const ALIASES: Record<string, string> = {
  name: 'nama',
  clan: 'marga',
  surname: 'marga',
  family_name: 'marga',
  gender: 'jenis_kelamin',
  sex: 'jenis_kelamin',
  jk: 'jenis_kelamin',
  kelamin: 'jenis_kelamin',
  birth: 'tanggal_lahir',
  birth_date: 'tanggal_lahir',
  birthdate: 'tanggal_lahir',
  lahir: 'tanggal_lahir',
  tgl_lahir: 'tanggal_lahir',
  death: 'tanggal_wafat',
  death_date: 'tanggal_wafat',
  deathdate: 'tanggal_wafat',
  wafat: 'tanggal_wafat',
  tgl_wafat: 'tanggal_wafat',
  notes: 'catatan',
  note: 'catatan',
  type: 'jenis',
  relation: 'jenis',
  from: 'dari',
  to: 'ke',
  kind: 'keterangan',
  status: 'keterangan',
  detail: 'keterangan',
  key: 'kunci',
  value: 'nilai',
};

export function normalizeHeader(header: string): string {
  const base = header.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ALIASES[base] ?? base;
}

export function detectTableKind(headers: string[]): TableKind | null {
  const set = new Set(headers.map(normalizeHeader));
  if (set.has('jenis') && set.has('dari') && set.has('ke')) return 'relations';
  if (set.has('nama') && set.has('id')) return 'persons';
  if (set.has('kunci') && set.has('nilai')) return 'meta';
  if (set.has('id') && set.has('x') && set.has('y')) return 'positions';
  return null;
}

export const RELATION_TYPE_OUT: Record<RelationType, string> = {
  parent: 'orang_tua',
  spouse: 'pasangan',
  sibling: 'saudara',
};
export const PARENT_KIND_OUT: Record<ParentKind, string> = {
  biological: 'kandung',
  adopted: 'angkat',
  step: 'tiri',
};
export const SPOUSE_STATUS_OUT: Record<SpouseStatus, string> = {
  married: 'menikah',
  divorced: 'cerai',
  widowed: 'cerai_mati',
};

const key = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, '_');

const RELATION_TYPE_IN: Record<string, RelationType> = {
  orang_tua: 'parent',
  orangtua: 'parent',
  parent: 'parent',
  pasangan: 'spouse',
  spouse: 'spouse',
  saudara: 'sibling',
  sibling: 'sibling',
};
const PARENT_KIND_IN: Record<string, ParentKind> = {
  kandung: 'biological',
  biological: 'biological',
  angkat: 'adopted',
  adopted: 'adopted',
  tiri: 'step',
  step: 'step',
};
const SPOUSE_STATUS_IN: Record<string, SpouseStatus> = {
  menikah: 'married',
  married: 'married',
  cerai: 'divorced',
  bercerai: 'divorced',
  divorced: 'divorced',
  cerai_mati: 'widowed',
  widowed: 'widowed',
};
const GENDER_IN: Record<string, Gender> = {
  l: 'L',
  lk: 'L',
  laki: 'L',
  'laki_laki': 'L',
  pria: 'L',
  m: 'L',
  male: 'L',
  p: 'P',
  pr: 'P',
  perempuan: 'P',
  wanita: 'P',
  f: 'P',
  female: 'P',
  x: 'X',
  '': 'X',
  '?': 'X',
};

export function relationTypeIn(value: string): string {
  return RELATION_TYPE_IN[key(value)] ?? value.trim();
}
export function parentKindIn(value: string): string | undefined {
  if (!value.trim()) return undefined;
  return PARENT_KIND_IN[key(value)] ?? value.trim();
}
export function spouseStatusIn(value: string): string | undefined {
  if (!value.trim()) return undefined;
  return SPOUSE_STATUS_IN[key(value)] ?? value.trim();
}
export function genderIn(value: string): string {
  return GENDER_IN[key(value)] ?? value.trim();
}
