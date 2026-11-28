import { describe, expect, it } from 'vitest';
import { GENERATION_GAP, NODE_SEP, NODE_WIDTH, placeNew, UNION_OFFSET, unionPosition } from '../src/graph/placement';
import type { Position } from '../src/model/types';
import { buildTree, parent, spouse } from './helpers';

const STEP = NODE_WIDTH + NODE_SEP;

describe('unionPosition', () => {
  it('is centered between partners, below the lower one', () => {
    expect(unionPosition({ x: 0, y: 0 }, { x: 200, y: 10 })).toEqual({ x: 100, y: 10 + UNION_OFFSET });
  });
});

describe('placeNew', () => {
  const tree = buildTree(
    [['dad'], ['mom'], ['kid'], ['wife'], ['loner'], ['kid2']],
    [spouse('dad', 'mom'), parent('dad', 'kid'), parent('mom', 'kid'), parent('dad', 'kid2'), parent('mom', 'kid2'), spouse('kid', 'wife')],
  );
  const placed = new Map<string, Position>([
    ['dad', { x: 0, y: 0 }],
    ['mom', { x: STEP, y: 0 }],
  ]);

  it('places a child below the middle of its parents', () => {
    expect(placeNew(tree, placed, ['kid']).get('kid')).toEqual({ x: STEP / 2, y: GENERATION_GAP });
  });

  it('places a spouse beside, and avoids overlaps', () => {
    const out = placeNew(tree, placed, ['kid', 'kid2', 'wife']);
    const kid = out.get('kid')!;
    expect(out.get('wife')!.y).toBe(kid.y);
    const row = [...out.values()].filter((p) => p.y === GENERATION_GAP).map((p) => p.x).sort((a, b) => a - b);
    expect(row).toHaveLength(3);
    for (let i = 1; i < row.length; i++) expect(row[i]! - row[i - 1]!).toBeGreaterThanOrEqual(STEP - 1);
  });

  it('places unrelated persons to the right of everything', () => {
    const pos = placeNew(tree, placed, ['loner']).get('loner')!;
    expect(pos.x).toBeGreaterThan(STEP);
    expect(pos.y).toBe(0);
  });

  it('works with nothing placed', () => {
    expect(placeNew(tree, new Map(), ['loner']).get('loner')).toEqual({ x: 0, y: 0 });
  });
});
