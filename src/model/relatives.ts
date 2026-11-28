import { ValidationError } from './errors';
import { newPersonId, newRelationId } from './ids';
import { addPerson, addRelation, checkRelation, type Op } from './ops';
import { biologicalParentIdsOf, normalizeRelation, parentIdsOf, parentKind, personName, treeLookup } from './rules';
import type { FamilyTree, Gender, ParentKind, Relation, SpouseStatus } from './types';

export type RelativeRole = 'spouse' | 'child' | 'parent' | 'sibling';

export interface NewPersonInput {
  name: string;
  clan?: string;
  gender: Gender;
  birthDate?: string;
}

export type PersonRef = { kind: 'new'; person: NewPersonInput } | { kind: 'existing'; id: string };

export interface RelativeOptions {
  status?: SpouseStatus;
  parentKind?: ParentKind;
  coParentId?: string;
  spouseOfExistingParent?: boolean;
}

export interface RelativeResult {
  tree: FamilyTree;
  personIds: string[];
}

const personIds = (tree: FamilyTree): Set<string> => new Set(treeLookup(tree).personIds);
const relationIds = (tree: FamilyTree): ReadonlySet<string> => treeLookup(tree).relationIds;

function resolve(tree: FamilyTree, ref: PersonRef): { tree: FamilyTree; id: string } {
  if (ref.kind === 'existing') {
    if (!tree.persons.some((p) => p.id === ref.id)) {
      throw new ValidationError(`Orang dengan ID "${ref.id}" tidak ditemukan.`);
    }
    return { tree, id: ref.id };
  }
  const id = newPersonId(personIds(tree));
  const { name, clan, gender, birthDate } = ref.person;
  return { tree: addPerson(tree, { id, name, gender, ...(clan ? { clan } : {}), ...(birthDate ? { birthDate } : {}) }), id };
}

function link(tree: FamilyTree, relation: Omit<Relation, 'id'>): FamilyTree {
  return addRelation(tree, { id: newRelationId(relationIds(tree)), ...relation });
}

function areSpouses(tree: FamilyTree, a: string, b: string): boolean {
  const key = normalizeRelation({ id: '', type: 'spouse', from: a, to: b });
  return tree.relations.some((r) => r.type === 'spouse' && r.from === key.from && r.to === key.to);
}

function requirePerson(tree: FamilyTree, id: string): void {
  if (!tree.persons.some((p) => p.id === id)) {
    throw new ValidationError(`Orang dengan ID "${id}" tidak ditemukan.`);
  }
}

export function addRelatives(
  tree: FamilyTree,
  personId: string,
  role: RelativeRole,
  refs: PersonRef[],
  options: RelativeOptions = {},
): RelativeResult {
  requirePerson(tree, personId);
  if (refs.length === 0) throw new ValidationError('Belum ada orang yang dipilih atau diisi.');
  if (role === 'parent' && refs.length > 1) throw new ValidationError('Tambahkan orang tua satu per satu.');

  let next = tree;
  const ids: string[] = [];
  const existingParents = tree.relations.filter((r) => r.type === 'parent' && r.to === personId);

  for (const ref of refs) {
    const resolved = resolve(next, ref);
    next = resolved.tree;
    const other = resolved.id;
    if (other === personId) throw new ValidationError('Seseorang tidak bisa berelasi dengan dirinya sendiri.');
    ids.push(other);

    switch (role) {
      case 'spouse':
        next = link(next, { type: 'spouse', from: personId, to: other, ...statusOf(options.status) });
        break;
      case 'child': {
        const kind = kindOf(options.parentKind);
        next = link(next, { type: 'parent', from: personId, to: other, ...kind });
        if (options.coParentId) {
          requirePerson(next, options.coParentId);
          next = link(next, { type: 'parent', from: options.coParentId, to: other, ...kind });
        }
        break;
      }
      case 'parent': {
        next = link(next, { type: 'parent', from: other, to: personId, ...kindOf(options.parentKind) });
        const [onlyParent] = existingParents;
        if (
          options.spouseOfExistingParent &&
          existingParents.length === 1 &&
          onlyParent &&
          !areSpouses(next, onlyParent.from, other)
        ) {
          next = link(next, { type: 'spouse', from: onlyParent.from, to: other });
        }
        break;
      }
      case 'sibling':
        if (existingParents.length > 0) {
          for (const p of existingParents) {
            next = link(next, { type: 'parent', from: p.from, to: other, ...kindOf(parentKind(p)) });
          }
        } else {
          next = link(next, { type: 'sibling', from: personId, to: other });
        }
        break;
    }
  }
  return { tree: next, personIds: ids };
}

export function addRelativesOp(
  personId: string,
  role: RelativeRole,
  refs: PersonRef[],
  options: RelativeOptions = {},
): Op {
  return (tree) => addRelatives(tree, personId, role, refs, options).tree;
}

function kindOf(kind: ParentKind | undefined): Pick<Relation, 'kind'> {
  return kind && kind !== 'biological' ? { kind } : {};
}

function statusOf(status: SpouseStatus | undefined): Pick<Relation, 'status'> {
  return status && status !== 'married' ? { status } : {};
}

export interface Candidate {
  id: string;
  name: string;
  reason: string | null;
}

// Same result as trying addRelatives (see tests), but without building new trees.
export function relativeProblem(
  tree: FamilyTree,
  personId: string,
  role: RelativeRole,
  candidateId: string,
  options: RelativeOptions = {},
): string | null {
  if (candidateId === personId) return 'Seseorang tidak bisa berelasi dengan dirinya sendiri.';
  const check = (relation: Omit<Relation, 'id'>) => checkRelation(tree, { id: '', ...relation });
  const tooManyBiological = (newBiological: number) =>
    biologicalParentIdsOf(tree, candidateId).length + newBiological > 2
      ? `${personName(tree, candidateId)} sudah punya 2 orang tua kandung. Pilih keterangan "angkat" atau "tiri", atau hapus salah satu orang tua.`
      : null;

  switch (role) {
    case 'spouse':
      return check({ type: 'spouse', from: personId, to: candidateId, ...statusOf(options.status) });
    case 'parent':
      return check({ type: 'parent', from: candidateId, to: personId, ...kindOf(options.parentKind) });
    case 'child': {
      const kind = kindOf(options.parentKind);
      const first = check({ type: 'parent', from: personId, to: candidateId, ...kind });
      if (first || !options.coParentId) return first;
      return (
        check({ type: 'parent', from: options.coParentId, to: candidateId, ...kind }) ??
        (kind.kind ? null : tooManyBiological(2))
      );
    }
    case 'sibling': {
      const parents = treeLookup(tree).parents.get(personId) ?? [];
      if (parents.length === 0) return check({ type: 'sibling', from: personId, to: candidateId });
      for (const p of parents) {
        const problem = check({ type: 'parent', from: p.from, to: candidateId, ...kindOf(parentKind(p)) });
        if (problem) return problem;
      }
      return tooManyBiological(parents.filter((p) => parentKind(p) === 'biological').length);
    }
  }
}

export function relativeCandidates(
  tree: FamilyTree,
  personId: string,
  role: RelativeRole,
  options: RelativeOptions = {},
): Candidate[] {
  return tree.persons
    .filter((p) => p.id !== personId)
    .map((p) => ({ id: p.id, name: p.name, reason: relativeProblem(tree, personId, role, p.id, options) }));
}

export function parentNames(tree: FamilyTree, personId: string): string[] {
  return parentIdsOf(tree, personId).map((id) => personName(tree, id));
}
