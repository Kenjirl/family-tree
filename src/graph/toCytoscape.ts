import { yearOf } from '../model/dates';
import type { FamilyTree, Person } from '../model/types';
import { getIndex } from './index';
import { BADGE_FONT_SCALE, BADGE_PAD_X, NODE_TEXT_WIDTH, nodeHeight, YEARS_FONT_SCALE } from './placement';

export interface NodeDef {
  group: 'nodes';
  data: {
    id: string;
    label?: string;
    partners?: [string, string];
    /** Footer node (marga badge, years): the person it belongs to. */
    owner?: string;
    /** Marga badge width in px. */
    w?: number;
    /** Person node height in px; grows with the number of name lines. */
    h?: number;
  };
  classes: string;
}

export interface EdgeDef {
  group: 'edges';
  data: { id: string; source: string; target: string };
  classes: string;
}

export type ElementDef = NodeDef | EdgeDef;

export const clanBadgeId = (personId: string): string => `b:${personId}`;
export const yearsLabelId = (personId: string): string => `y:${personId}`;

/** Width in px of `text` in the node label font. The renderer passes a canvas-based one. */
export type MeasureText = (text: string) => number;
// Rough width of the 12.5px semibold node font, for headless use and tests.
export const estimateTextWidth: MeasureText = (text) => text.length * 7.2;

const ELLIPSIS = '…';

/** Longest prefix of `text` (ending in `…` if cut) that fits `max`. */
function truncate(text: string, max: number, measure: MeasureText): string {
  if (measure(text) <= max) return text;
  let end = text.length;
  while (end > 0 && measure(text.slice(0, end).trimEnd() + ELLIPSIS) > max) end--;
  return end > 0 ? text.slice(0, end).trimEnd() + ELLIPSIS : '';
}

/** Splits a name into at most two lines that each fit `max`; the second is cut with `…` if needed. */
export function wrapName(name: string, max: number, measure: MeasureText = estimateTextWidth): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['', ''];
  let first = words[0]!;
  let i = 1;
  if (measure(first) > max) {
    // A single word wider than the node: break it by characters.
    let end = first.length;
    while (end > 1 && measure(first.slice(0, end)) > max) end--;
    words[0] = first.slice(end);
    first = first.slice(0, end);
    i = 0;
  }
  while (i < words.length && measure(`${first} ${words[i]}`) <= max) first += ` ${words[i++]}`;
  return [first, truncate(words.slice(i).join(' '), max, measure)];
}

export const unionId = (a: string, b: string): string => (a < b ? `u:${a}:${b}` : `u:${b}:${a}`);
export const implicitUnionId = (a: string, b: string): string => (a < b ? `ui:${a}:${b}` : `ui:${b}:${a}`);

export function lifespan(person: Pick<Person, 'birthDate' | 'deathDate'>): string {
  const birth = person.birthDate ? yearOf(person.birthDate) : '';
  const death = person.deathDate ? yearOf(person.deathDate) : '';
  if (birth && death) return `${birth}–${death}`;
  if (death) return `?–${death}`;
  return birth;
}

/** Node label: the name, on at most two lines. Years and marga are separate footer nodes. */
export function personLabel(person: Person, measure: MeasureText = estimateTextWidth): string {
  const [first, second] = wrapName(person.name, NODE_TEXT_WIDTH, measure);
  return second ? `${first}\n${second}` : first;
}

/** Marga badge text and width, shortened so the badge does not run into the years on the same row. */
export function clanBadge(person: Person, measure: MeasureText = estimateTextWidth): { label: string; w: number } {
  const span = lifespan(person);
  // Footer text uses smaller fonts than `measure` assumes.
  const room = NODE_TEXT_WIDTH + 2 - (span ? measure(span) * YEARS_FONT_SCALE + 6 : 0);
  const badgeText = (t: string) => measure(t) * BADGE_FONT_SCALE;
  const label = truncate(person.clan ?? '', room - 2 * BADGE_PAD_X, badgeText);
  return { label, w: Math.ceil(badgeText(label) + 2 * BADGE_PAD_X) };
}

export function toCytoscape(tree: FamilyTree, measure: MeasureText = estimateTextWidth): ElementDef[] {
  const index = getIndex(tree);
  const nodes: NodeDef[] = [];
  const edges: EdgeDef[] = [];
  const unions = new Map<string, NodeDef>();

  const addUnion = (a: string, b: string, implicit: boolean, extraClass = '') => {
    const [x, y] = a < b ? [a, b] : [b, a];
    const id = implicit ? implicitUnionId(x, y) : unionId(x, y);
    if (unions.has(id)) return id;
    const classes = ['union', implicit && 'implicit', extraClass].filter(Boolean).join(' ');
    const node: NodeDef = { group: 'nodes', data: { id, partners: [x, y] }, classes };
    unions.set(id, node);
    nodes.push(node);
    const edgeClasses = ['spouse-edge', implicit && 'implicit', extraClass].filter(Boolean).join(' ');
    for (const partner of [x, y]) {
      edges.push({ group: 'edges', data: { id: `e:${id}:${partner}`, source: partner, target: id }, classes: edgeClasses });
    }
    return id;
  };

  const seen = new Set<string>();
  for (const person of tree.persons) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    const label = personLabel(person, measure);
    const lines = label.split('\n').length;
    const classes = ['person', `gender-${person.gender}`, `lines-${lines}`, person.deathDate && 'deceased']
      .filter(Boolean)
      .join(' ');
    nodes.push({ group: 'nodes', data: { id: person.id, label, h: nodeHeight(lines) }, classes });
    if (person.clan) {
      nodes.push({
        group: 'nodes',
        data: { id: clanBadgeId(person.id), ...clanBadge(person, measure), owner: person.id },
        classes: 'node-text clan-badge',
      });
    }
    const span = lifespan(person);
    if (span) {
      nodes.push({
        group: 'nodes',
        data: { id: yearsLabelId(person.id), label: span, owner: person.id },
        classes: 'node-text years-label',
      });
    }
  }

  for (const r of tree.relations) {
    if (r.type !== 'spouse' || !index.persons.has(r.from) || !index.persons.has(r.to) || r.from === r.to) continue;
    const status = r.status ?? 'married';
    addUnion(r.from, r.to, false, status === 'married' ? '' : status);
  }

  for (const person of tree.persons) {
    const links = index.parents.get(person.id) ?? [];
    const bio = links.filter((l) => l.kind === 'biological');
    const viaUnion = new Set<string>();

    if (bio.length >= 2) {
      const [a, b] = [bio[0]!.id, bio[1]!.id];
      const id = unions.has(unionId(a, b)) ? unionId(a, b) : addUnion(a, b, true);
      edges.push({ group: 'edges', data: { id: `e:${id}:${person.id}`, source: id, target: person.id }, classes: 'child-edge' });
      viaUnion.add(bio[0]!.relationId).add(bio[1]!.relationId);
    }

    for (const link of links) {
      if (viaUnion.has(link.relationId)) continue;
      const classes = link.kind === 'biological' ? 'child-edge' : `child-edge ${link.kind}`;
      edges.push({
        group: 'edges',
        data: { id: `e:${link.relationId}`, source: link.id, target: person.id },
        classes,
      });
    }
  }

  for (const r of tree.relations) {
    if (r.type !== 'sibling' || !index.persons.has(r.from) || !index.persons.has(r.to) || r.from === r.to) continue;
    edges.push({ group: 'edges', data: { id: `e:${r.id}`, source: r.from, target: r.to }, classes: 'sibling-edge' });
  }

  return [...nodes, ...edges];
}
