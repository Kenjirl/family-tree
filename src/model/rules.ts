import type { FamilyTree, ParentKind, Relation, SpouseStatus } from './types';

export const RELATION_TYPES = ['parent', 'spouse', 'sibling'] as const;
export const PARENT_KINDS: readonly ParentKind[] = ['biological', 'adopted', 'step'];
export const SPOUSE_STATUSES: readonly SpouseStatus[] = ['married', 'divorced', 'widowed'];

export function parentKind(rel: Relation): ParentKind {
  return rel.kind ?? 'biological';
}

export function normalizeRelation(rel: Relation): Relation {
  const out: Relation = { id: rel.id, type: rel.type, from: rel.from, to: rel.to };
  if (rel.type !== 'parent' && out.from > out.to) {
    out.from = rel.to;
    out.to = rel.from;
  }
  if (rel.type === 'parent' && rel.kind !== undefined) out.kind = rel.kind;
  if (rel.type === 'spouse' && rel.status !== undefined) out.status = rel.status;
  return out;
}

export function relationKey(rel: Pick<Relation, 'type' | 'from' | 'to'>): string {
  return `${rel.type}|${rel.from}|${rel.to}`;
}

export interface TreeLookup {
  personIds: Set<string>;
  relationIds: Set<string>;
  relationKeys: Set<string>;
  parents: Map<string, Relation[]>;
}

// Trees are immutable, so lookups are cached per tree object.
const lookupCache = new WeakMap<FamilyTree, TreeLookup>();

export function treeLookup(tree: FamilyTree): TreeLookup {
  let lookup = lookupCache.get(tree);
  if (lookup) return lookup;
  lookup = {
    personIds: new Set(tree.persons.map((p) => p.id)),
    relationIds: new Set(),
    relationKeys: new Set(),
    parents: new Map(),
  };
  for (const r of tree.relations) {
    lookup.relationIds.add(r.id);
    lookup.relationKeys.add(relationKey(normalizeRelation(r)));
    if (r.type !== 'parent') continue;
    const list = lookup.parents.get(r.to);
    if (list) list.push(r);
    else lookup.parents.set(r.to, [r]);
  }
  lookupCache.set(tree, lookup);
  return lookup;
}

export function isAncestor(tree: FamilyTree, ancestorId: string, personId: string): boolean {
  const parents = treeLookup(tree).parents;
  const seen = new Set<string>();
  const stack = [personId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const r of parents.get(current) ?? []) {
      if (r.from === ancestorId) return true;
      if (!seen.has(r.from)) {
        seen.add(r.from);
        stack.push(r.from);
      }
    }
  }
  return false;
}

export function parentIdsOf(tree: FamilyTree, childId: string): string[] {
  return (treeLookup(tree).parents.get(childId) ?? []).map((r) => r.from);
}

export function biologicalParentIdsOf(tree: FamilyTree, childId: string): string[] {
  return [
    ...new Set(
      (treeLookup(tree).parents.get(childId) ?? []).filter((r) => parentKind(r) === 'biological').map((r) => r.from),
    ),
  ];
}

export function sharesParent(tree: FamilyTree, a: string, b: string): boolean {
  const pa = new Set(parentIdsOf(tree, a));
  return parentIdsOf(tree, b).some((p) => pa.has(p));
}

export function personName(tree: FamilyTree, id: string): string {
  return tree.persons.find((p) => p.id === id)?.name || id;
}
