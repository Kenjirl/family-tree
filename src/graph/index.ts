import type { FamilyTree, ParentKind, Person, SpouseStatus } from '../model/types';

export interface ParentLink {
  id: string;
  kind: ParentKind;
  relationId: string;
}

export interface SpouseLink {
  id: string;
  status: SpouseStatus;
  relationId: string;
}

export interface SiblingLink {
  id: string;
  relationId: string;
}

export interface RelationIndex {
  persons: Map<string, Person>;
  parents: Map<string, ParentLink[]>;
  children: Map<string, ParentLink[]>;
  spouses: Map<string, SpouseLink[]>;
  manualSiblings: Map<string, SiblingLink[]>;
}

const cache = new WeakMap<FamilyTree, RelationIndex>();

export function getIndex(tree: FamilyTree): RelationIndex {
  let index = cache.get(tree);
  if (!index) {
    index = buildIndex(tree);
    cache.set(tree, index);
  }
  return index;
}

function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function buildIndex(tree: FamilyTree): RelationIndex {
  const index: RelationIndex = {
    persons: new Map(tree.persons.map((p) => [p.id, p])),
    parents: new Map(),
    children: new Map(),
    spouses: new Map(),
    manualSiblings: new Map(),
  };
  for (const r of tree.relations) {
    if (!index.persons.has(r.from) || !index.persons.has(r.to) || r.from === r.to) continue;
    switch (r.type) {
      case 'parent': {
        const kind = r.kind ?? 'biological';
        push(index.parents, r.to, { id: r.from, kind, relationId: r.id });
        push(index.children, r.from, { id: r.to, kind, relationId: r.id });
        break;
      }
      case 'spouse': {
        const status = r.status ?? 'married';
        push(index.spouses, r.from, { id: r.to, status, relationId: r.id });
        push(index.spouses, r.to, { id: r.from, status, relationId: r.id });
        break;
      }
      case 'sibling':
        push(index.manualSiblings, r.from, { id: r.to, relationId: r.id });
        push(index.manualSiblings, r.to, { id: r.from, relationId: r.id });
        break;
    }
  }
  return index;
}
