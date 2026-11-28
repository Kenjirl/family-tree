import type { FamilyTree, Position } from '../model/types';
import { childrenOf, parentsOf, siblingsOf, spousesOf } from './queries';

export const NODE_WIDTH = 150;
/** Height of one name line (font size × line-height). */
export const NAME_LINE_HEIGHT = 18;
/** Most lines a name is wrapped into. */
export const MAX_NAME_LINES = 2;
/** Distance from the node's top edge to the top of the name. */
export const NAME_TOP = 8;
/** Footer row (years, marga) below the name: divider and row center, measured from the node's bottom edge. */
export const DIVIDER_FROM_BOTTOM = 24.5;
export const FOOTER_FROM_BOTTOM = 13;
/** Node height for a name of `lines` lines; it grows with the name. */
export const nodeHeight = (lines: number): number =>
  NAME_TOP + Math.max(1, lines) * NAME_LINE_HEIGHT + 3.5 + DIVIDER_FROM_BOTTOM;
/** Tallest node; used for spacing (union offset, free-slot checks). */
export const NODE_HEIGHT = nodeHeight(MAX_NAME_LINES);
/** Inner horizontal padding of a person node; name and footer text start/end here. */
export const NODE_PAD_X = 10;
/** Width available for one line of text inside a person node. */
export const NODE_TEXT_WIDTH = NODE_WIDTH - 2 * NODE_PAD_X;
/** Node label font, and the footer's smaller sizes as a fraction of it. */
export const NODE_FONT_SIZE = 12.5;
export const NODE_FONT_WEIGHT = 600;
export const YEARS_FONT_SCALE = 0.88;
export const BADGE_FONT_SCALE = 0.8;
export const BADGE_HEIGHT = 16;
/** Horizontal padding inside the marga badge, per side. */
export const BADGE_PAD_X = 7;
export const UNION_SIZE = 8;
export const NODE_SEP = 40;
export const RANK_SEP = 40;
export const UNION_OFFSET = NODE_HEIGHT / 2 + RANK_SEP + UNION_SIZE / 2;
export const GENERATION_GAP = 2 * UNION_OFFSET;
const H_STEP = NODE_WIDTH + NODE_SEP;

const footerY = (person: Position, height: number) => person.y + height / 2 - FOOTER_FROM_BOTTOM;

/** Left end of the years text in the footer row of a node `height` px tall. */
export function yearsLabelPosition(person: Position, height: number): Position {
  return { x: person.x - NODE_WIDTH / 2 + NODE_PAD_X, y: footerY(person, height) };
}

/** Center of a marga badge `width` px wide, right-aligned in the footer row of a node `height` px tall. */
export function clanBadgePosition(person: Position, width: number, height: number): Position {
  return { x: person.x + NODE_WIDTH / 2 - NODE_PAD_X + 2 - width / 2, y: footerY(person, height) };
}

export function unionPosition(a: Position, b: Position): Position {
  return { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + UNION_OFFSET };
}

function isFree(pos: Position, occupied: Position[]): boolean {
  return occupied.every((o) => Math.abs(o.x - pos.x) >= H_STEP - 1 || Math.abs(o.y - pos.y) >= NODE_HEIGHT);
}

function freeSlot(anchor: Position, occupied: Position[]): Position {
  for (let k = 0; ; k++) {
    const candidate = { x: anchor.x + k * H_STEP, y: anchor.y };
    if (isFree(candidate, occupied)) return candidate;
  }
}

function anchorFor(tree: FamilyTree, id: string, placed: Map<string, Position>): Position | undefined {
  const get = (ids: Iterable<string>) => [...ids].map((x) => placed.get(x)).filter((p): p is Position => !!p);

  const [spouse] = get(spousesOf(tree, id));
  if (spouse) return { x: spouse.x + H_STEP, y: spouse.y };

  const parents = get(parentsOf(tree, id));
  if (parents.length > 0) {
    const x = parents.reduce((sum, p) => sum + p.x, 0) / parents.length;
    const y = Math.max(...parents.map((p) => p.y));
    return { x, y: y + GENERATION_GAP };
  }

  const [child] = get(childrenOf(tree, id));
  if (child) return { x: child.x, y: child.y - GENERATION_GAP };

  const [sibling] = get(siblingsOf(tree, id).map((s) => s.id));
  if (sibling) return { x: sibling.x + H_STEP, y: sibling.y };

  return undefined;
}

export function placeNew(
  tree: FamilyTree,
  placed: ReadonlyMap<string, Position>,
  missing: readonly string[],
): Map<string, Position> {
  const all = new Map(placed);
  const result = new Map<string, Position>();
  const pending = new Set(missing);

  const put = (id: string, pos: Position) => {
    all.set(id, pos);
    result.set(id, pos);
    pending.delete(id);
  };

  while (pending.size > 0) {
    let progress = false;
    for (const id of pending) {
      const anchor = anchorFor(tree, id, all);
      if (anchor) {
        put(id, freeSlot(anchor, [...all.values()]));
        progress = true;
      }
    }
    if (!progress) {
      const id = pending.values().next().value as string;
      const positions = [...all.values()];
      const anchor =
        positions.length === 0
          ? { x: 0, y: 0 }
          : { x: Math.max(...positions.map((p) => p.x)) + H_STEP, y: Math.min(...positions.map((p) => p.y)) };
      put(id, freeSlot(anchor, positions));
    }
  }
  return result;
}
