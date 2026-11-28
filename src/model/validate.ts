import { comparePartialDates, isPartialDate } from './dates';
import {
  normalizeRelation,
  PARENT_KINDS,
  parentKind,
  RELATION_TYPES,
  relationKey,
  sharesParent,
  SPOUSE_STATUSES,
} from './rules';
import type { FamilyTree, Person, Relation } from './types';
import { t } from '../i18n';

export interface IssueLocation {
  source: string;
  row?: number;
}

export type IssueCode =
  | 'person-missing-id'
  | 'person-missing-name'
  | 'person-duplicate-id'
  | 'person-invalid-gender'
  | 'person-invalid-date'
  | 'person-death-before-birth'
  | 'relation-unknown-type'
  | 'relation-missing-person'
  | 'relation-self'
  | 'relation-invalid-detail'
  | 'relation-duplicate'
  | 'relation-redundant-sibling'
  | 'parent-cycle'
  | 'too-many-biological-parents'
  | 'child-born-before-parent'
  | 'position-unknown-person'
  | 'position-invalid'
  | 'file-unsupported'
  | 'file-unreadable'
  | 'format-unknown'
  | 'format-newer'
  | 'table-missing'
  | 'column-missing'
  | 'date-unrecognized';

export interface Issue {
  code: IssueCode;
  message: string;
  location?: IssueLocation;
}

export interface ValidationResult {
  errors: Issue[];
  warnings: Issue[];
}

export interface ValidateOptions {
  locations?: {
    persons?: (IssueLocation | undefined)[];
    relations?: (IssueLocation | undefined)[];
    positions?: Record<string, IssueLocation | undefined>;
  };
}

export function formatIssue(issue: Issue): string {
  if (!issue.location) return issue.message;
  const { source, row } = issue.location;
  return `${source}${row !== undefined ? t('issue.row', { row }) : ''}: ${issue.message}`;
}

export function validateTree(tree: FamilyTree, options: ValidateOptions = {}): ValidationResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const locs = options.locations ?? {};
  const personLoc = (i: number): IssueLocation => locs.persons?.[i] ?? { source: 'Orang', row: i + 1 };
  const relationLoc = (i: number): IssueLocation => locs.relations?.[i] ?? { source: 'Relasi', row: i + 1 };

  const persons = new Map<string, Person>();
  tree.persons.forEach((p, i) => {
    const location = personLoc(i);
    const id = (p.id ?? '').trim();
    if (!id) {
      errors.push({ code: 'person-missing-id', location, message: t('val.missingId') });
      return;
    }
    if (!(p.name ?? '').trim()) {
      errors.push({
        code: 'person-missing-name',
        location,
        message: t('val.missingName', { id }),
      });
    }
    if (persons.has(id)) {
      errors.push({
        code: 'person-duplicate-id',
        location,
        message: t('val.duplicateId', { id }),
      });
      return;
    }
    persons.set(id, p);

    if (!['L', 'P', 'X'].includes(p.gender)) {
      warnings.push({
        code: 'person-invalid-gender',
        location,
        message: t('val.gender', { value: String(p.gender), name: p.name || id }),
      });
    }
    let datesValid = true;
    for (const [field, label] of [
      ['birthDate', t('val.birthDate')],
      ['deathDate', t('val.deathDate')],
    ] as const) {
      const value = p[field];
      if (value !== undefined && value !== '' && !isPartialDate(value)) {
        datesValid = false;
        warnings.push({
          code: 'person-invalid-date',
          location,
          message: t('val.dateFormat', { label, value, name: p.name || id }),
        });
      }
    }
    if (datesValid && p.birthDate && p.deathDate && comparePartialDates(p.deathDate, p.birthDate) < 0) {
      warnings.push({
        code: 'person-death-before-birth',
        location,
        message: t('val.deathBeforeBirth', { name: p.name || id, death: p.deathDate, birth: p.birthDate }),
      });
    }
  });

  const name = (id: string) => persons.get(id)?.name || id;
  const validDate = (d: string | undefined) => (d && isPartialDate(d) ? d : undefined);

  const seenKeys = new Set<string>();
  const valid: { rel: Relation; index: number }[] = [];
  tree.relations.forEach((raw, i) => {
    const location = relationLoc(i);
    if (!RELATION_TYPES.includes(raw.type)) {
      errors.push({
        code: 'relation-unknown-type',
        location,
        message: t('val.relationType', { type: String(raw.type) }),
      });
      return;
    }
    const rel = normalizeRelation(raw);
    const missing = [rel.from, rel.to].filter((id) => !persons.has(id));
    if (missing.length > 0) {
      errors.push({
        code: 'relation-missing-person',
        location,
        message: t('val.missingRef', { ids: missing.map((m) => `"${m}"`).join(', ') }),
      });
      return;
    }
    if (rel.from === rel.to) {
      errors.push({
        code: 'relation-self',
        location,
        message: t('val.selfRelation', { name: name(rel.from) }),
      });
      return;
    }
    if (rel.kind !== undefined && !PARENT_KINDS.includes(rel.kind)) {
      warnings.push({
        code: 'relation-invalid-detail',
        location,
        message: t('val.parentKind', { value: String(rel.kind) }),
      });
    }
    if (rel.status !== undefined && !SPOUSE_STATUSES.includes(rel.status)) {
      warnings.push({
        code: 'relation-invalid-detail',
        location,
        message: t('val.spouseStatus', { value: String(rel.status) }),
      });
    }
    const key = relationKey(rel);
    if (seenKeys.has(key)) {
      warnings.push({
        code: 'relation-duplicate',
        location,
        message: t('val.duplicate', { a: name(rel.from), b: name(rel.to) }),
      });
      return;
    }
    seenKeys.add(key);
    valid.push({ rel, index: i });
  });

  const validTree: FamilyTree = { ...tree, relations: valid.map((v) => v.rel) };

  const bioCount = new Map<string, number>();
  for (const { rel, index } of valid) {
    if (rel.type !== 'parent') continue;
    if (parentKind(rel) === 'biological') {
      const count = (bioCount.get(rel.to) ?? 0) + 1;
      bioCount.set(rel.to, count);
      if (count === 3) {
        warnings.push({
          code: 'too-many-biological-parents',
          location: relationLoc(index),
          message: t('val.tooManyBiological', { name: name(rel.to) }),
        });
      }
    }
    const childBirth = validDate(persons.get(rel.to)?.birthDate);
    const parentBirth = validDate(persons.get(rel.from)?.birthDate);
    if (childBirth && parentBirth && comparePartialDates(childBirth, parentBirth) < 0) {
      warnings.push({
        code: 'child-born-before-parent',
        location: relationLoc(index),
        message: t('val.childBeforeParent', { child: name(rel.to), childBirth, parent: name(rel.from), parentBirth }),
      });
    }
  }

  for (const { rel, index } of valid) {
    if (rel.type === 'sibling' && sharesParent(validTree, rel.from, rel.to)) {
      warnings.push({
        code: 'relation-redundant-sibling',
        location: relationLoc(index),
        message: t('val.redundantSibling', { a: name(rel.from), b: name(rel.to) }),
      });
    }
  }

  for (const cycle of findParentCycles(valid)) {
    errors.push({
      code: 'parent-cycle',
      location: relationLoc(cycle.closingIndex),
      message: t('val.cycle', { path: cycle.path.map(name).join(' → ') }),
    });
  }

  for (const [id, pos] of Object.entries(tree.positions ?? {})) {
    const location = locs.positions?.[id] ?? { source: 'Posisi' };
    if (!persons.has(id)) {
      warnings.push({
        code: 'position-unknown-person',
        location,
        message: t('val.positionUnknown', { id }),
      });
    } else if (!Number.isFinite(pos?.x) || !Number.isFinite(pos?.y)) {
      warnings.push({
        code: 'position-invalid',
        location,
        message: t('val.positionInvalid', { name: name(id) }),
      });
    }
  }

  return { errors, warnings };
}

interface Cycle {
  path: string[];
  closingIndex: number;
}

function findParentCycles(relations: { rel: Relation; index: number }[]): Cycle[] {
  const children = new Map<string, { to: string; index: number }[]>();
  for (const { rel, index } of relations) {
    if (rel.type !== 'parent') continue;
    const list = children.get(rel.from);
    if (list) list.push({ to: rel.to, index });
    else children.set(rel.from, [{ to: rel.to, index }]);
  }

  const state = new Map<string, 'active' | 'done'>();
  const stack: string[] = [];
  const cycles: Cycle[] = [];

  const visit = (node: string) => {
    state.set(node, 'active');
    stack.push(node);
    for (const edge of children.get(node) ?? []) {
      const s = state.get(edge.to);
      if (s === 'active') {
        cycles.push({ path: [...stack.slice(stack.indexOf(edge.to)), edge.to], closingIndex: edge.index });
      } else if (s === undefined) {
        visit(edge.to);
      }
    }
    stack.pop();
    state.set(node, 'done');
  };

  for (const node of children.keys()) if (!state.has(node)) visit(node);
  return cycles;
}
