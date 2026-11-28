import type { FamilyTree } from '../model/types';
import { familySide, type FamilySideOptions } from './queries';
import { toCytoscape, type ElementDef } from './toCytoscape';

// Lit: persons in the side, unions with both partners (or one partner and a child) lit, edges between lit ends.
export function highlightedIds(elements: ElementDef[], side: ReadonlySet<string>): Set<string> {
  const lit = new Set<string>();
  const unionChildren = new Map<string, string[]>();
  for (const el of elements) {
    if (el.group !== 'edges') continue;
    const list = unionChildren.get(el.data.source);
    if (list) list.push(el.data.target);
    else unionChildren.set(el.data.source, [el.data.target]);
  }

  for (const el of elements) {
    if (el.group !== 'nodes') continue;
    if (el.data.owner) {
      if (side.has(el.data.owner)) lit.add(el.data.id);
      continue;
    }
    const partners = el.data.partners;
    if (!partners) {
      if (side.has(el.data.id)) lit.add(el.data.id);
      continue;
    }
    const inSide = partners.filter((p) => side.has(p)).length;
    const childInSide = (unionChildren.get(el.data.id) ?? []).some((c) => side.has(c));
    if (inSide === 2 || (inSide === 1 && childInSide)) lit.add(el.data.id);
  }

  for (const el of elements) {
    if (el.group === 'edges' && lit.has(el.data.source) && lit.has(el.data.target)) lit.add(el.data.id);
  }
  return lit;
}

export interface HighlightResult {
  persons: Set<string>;
  elements: Set<string>;
}

export function computeHighlight(tree: FamilyTree, personId: string, opts: FamilySideOptions = {}): HighlightResult {
  const persons = familySide(tree, personId, opts);
  return { persons, elements: highlightedIds(toCytoscape(tree), persons) };
}
