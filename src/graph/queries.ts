import type { FamilyTree } from '../model/types';
import { getIndex } from './index';

const unique = (ids: Iterable<string>): string[] => [...new Set(ids)];

export function parentsOf(tree: FamilyTree, id: string): string[] {
  return unique((getIndex(tree).parents.get(id) ?? []).map((l) => l.id));
}

export function biologicalParentsOf(tree: FamilyTree, id: string): string[] {
  return unique(
    (getIndex(tree).parents.get(id) ?? []).filter((l) => l.kind === 'biological').map((l) => l.id),
  );
}

export function childrenOf(tree: FamilyTree, id: string): string[] {
  return unique((getIndex(tree).children.get(id) ?? []).map((l) => l.id));
}

export function spousesOf(tree: FamilyTree, id: string): string[] {
  return unique((getIndex(tree).spouses.get(id) ?? []).map((l) => l.id));
}

export function manualSiblingsClosure(tree: FamilyTree, ids: Iterable<string>): Set<string> {
  const index = getIndex(tree);
  const result = new Set(ids);
  const queue = [...result];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const link of index.manualSiblings.get(current) ?? []) {
      if (!result.has(link.id)) {
        result.add(link.id);
        queue.push(link.id);
      }
    }
  }
  return result;
}

export interface SiblingInfo {
  id: string;
  type: 'full' | 'half' | 'unknown';
  manual: boolean;
}

export function siblingsOf(tree: FamilyTree, id: string): SiblingInfo[] {
  const manualGroup = manualSiblingsClosure(tree, [id]);
  const result = new Map<string, SiblingInfo>();

  const bioKey = (pid: string) => biologicalParentsOf(tree, pid).sort().join('|');
  const ownBio = bioKey(id);

  const sharedParentSiblings = (pid: string): string[] =>
    unique(parentsOf(tree, pid).flatMap((parent) => childrenOf(tree, parent))).filter((c) => c !== pid);

  for (const s of sharedParentSiblings(id)) {
    const full = ownBio !== '' && bioKey(s) === ownBio;
    result.set(s, { id: s, type: full ? 'full' : 'half', manual: false });
  }
  for (const member of manualGroup) {
    const candidates = member === id ? [] : [member, ...sharedParentSiblings(member)];
    for (const s of candidates) {
      if (s === id) continue;
      const existing = result.get(s);
      if (existing) existing.manual = true;
      else result.set(s, { id: s, type: 'unknown', manual: true });
    }
  }
  return [...result.values()];
}

function bfs(start: Iterable<string>, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...start];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const n of next(current)) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

export function ancestorsOf(tree: FamilyTree, id: string): Set<string> {
  const result = bfs([id], (x) => parentsOf(tree, x));
  result.delete(id);
  return result;
}

export function descendantsOf(tree: FamilyTree, id: string): Set<string> {
  const result = bfs([id], (x) => childrenOf(tree, x));
  result.delete(id);
  return result;
}

export interface FamilySideOptions {
  includeSpouses?: boolean;
}

// {p} ∪ ancestors, + manual siblings, + all their descendants, + spouses (optional). See SPEC §6.
export function familySide(tree: FamilyTree, id: string, opts: FamilySideOptions = {}): Set<string> {
  if (!getIndex(tree).persons.has(id)) return new Set();
  const roots = manualSiblingsClosure(tree, [id, ...ancestorsOf(tree, id)]);
  const side = new Set(roots);
  for (const r of roots) for (const d of descendantsOf(tree, r)) side.add(d);
  if (opts.includeSpouses ?? true) {
    for (const member of [...side]) for (const s of spousesOf(tree, member)) side.add(s);
  }
  return side;
}

export function generationOf(tree: FamilyTree, id: string): number {
  const memo = new Map<string, number>();
  const depth = (x: string, visiting: Set<string>): number => {
    const cached = memo.get(x);
    if (cached !== undefined) return cached;
    if (visiting.has(x)) return 0;
    visiting.add(x);
    let max = 0;
    for (const p of parentsOf(tree, x)) max = Math.max(max, depth(p, visiting) + 1);
    visiting.delete(x);
    memo.set(x, max);
    return max;
  };
  return depth(id, new Set());
}
