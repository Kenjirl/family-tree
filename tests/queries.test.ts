import { describe, expect, it } from 'vitest';
import {
  ancestorsOf,
  childrenOf,
  descendantsOf,
  familySide,
  generationOf,
  parentsOf,
  siblingsOf,
  spousesOf,
} from '../src/graph/queries';
import { buildTree, parent, sampleTree, sibling, spouse } from './helpers';

const sorted = (ids: Iterable<string>) => [...ids].sort();
const tree = sampleTree();

describe('basic queries on the sample tree', () => {
  it('parents, children, spouses', () => {
    expect(sorted(parentsOf(tree, 'p_ayah001'))).toEqual(['p_kakek01', 'p_nenek01']);
    expect(sorted(childrenOf(tree, 'p_kakek01'))).toEqual(['p_ayah001', 'p_paman01']);
    expect(spousesOf(tree, 'p_ibu0001')).toEqual(['p_ayah001']);
    expect(parentsOf(tree, 'p_kakek01')).toEqual([]);
  });

  it('ancestors and descendants', () => {
    expect(sorted(ancestorsOf(tree, 'p_anak001'))).toEqual(['p_ayah001', 'p_ibu0001', 'p_kakek01', 'p_nenek01']);
    expect(sorted(descendantsOf(tree, 'p_nenek01'))).toEqual(['p_anak001', 'p_ayah001', 'p_paman01']);
  });

  it('generation depth', () => {
    expect(generationOf(tree, 'p_kakek01')).toBe(0);
    expect(generationOf(tree, 'p_ayah001')).toBe(1);
    expect(generationOf(tree, 'p_anak001')).toBe(2);
  });
});

describe('siblingsOf', () => {
  it('marks full siblings (same biological parents)', () => {
    expect(siblingsOf(tree, 'p_ayah001')).toEqual([{ id: 'p_paman01', type: 'full', manual: false }]);
  });

  it('marks half siblings (one shared parent)', () => {
    const t = buildTree(
      [['m'], ['f1'], ['f2'], ['a'], ['b'], ['c']],
      [parent('m', 'a'), parent('f1', 'a'), parent('m', 'b'), parent('f1', 'b'), parent('m', 'c'), parent('f2', 'c')],
    );
    const result = siblingsOf(t, 'a').sort((x, y) => x.id.localeCompare(y.id));
    expect(result).toEqual([
      { id: 'b', type: 'full', manual: false },
      { id: 'c', type: 'half', manual: false },
    ]);
    const t2 = buildTree(
      [['m'], ['f'], ['x'], ['y'], ['z']],
      [parent('m', 'x'), parent('m', 'y'), parent('f', 'y'), parent('f', 'z')],
    );
    expect(siblingsOf(t2, 'x').map((s) => s.id)).toEqual(['y']);
  });

  it('treats a single shared parent with no other parents as half', () => {
    const t = buildTree([['m'], ['a'], ['b'], ['f']], [parent('m', 'a'), parent('m', 'b'), parent('f', 'b')]);
    expect(siblingsOf(t, 'a')).toEqual([{ id: 'b', type: 'half', manual: false }]);
  });

  it('follows manual sibling relations transitively', () => {
    expect(siblingsOf(tree, 'p_kakek01')).toEqual([{ id: 'p_kakaknk', type: 'unknown', manual: true }]);
    const t = buildTree([['a'], ['b'], ['c']], [sibling('a', 'b'), sibling('b', 'c')]);
    expect(sorted(siblingsOf(t, 'a').map((s) => s.id))).toEqual(['b', 'c']);
    expect(siblingsOf(t, 'c').every((s) => s.manual && s.type === 'unknown')).toBe(true);
  });
});

describe('familySide (§6 example)', () => {
  it('Budi with spouses: Budi, Ahmad, Siti, Joko, Hasan, Andi, Rina', () => {
    expect(sorted(familySide(tree, 'p_ayah001'))).toEqual(
      sorted(['p_ayah001', 'p_kakek01', 'p_nenek01', 'p_paman01', 'p_kakaknk', 'p_anak001', 'p_ibu0001']),
    );
  });

  it('Budi without spouses excludes Rina', () => {
    expect(sorted(familySide(tree, 'p_ayah001', { includeSpouses: false }))).toEqual(
      sorted(['p_ayah001', 'p_kakek01', 'p_nenek01', 'p_paman01', 'p_kakaknk', 'p_anak001']),
    );
  });

  it("Rina's side does not include Ahmad's family except Budi (spouse) and Andi (child)", () => {
    expect(sorted(familySide(tree, 'p_ibu0001'))).toEqual(sorted(['p_ibu0001', 'p_anak001', 'p_ayah001']));
    expect(sorted(familySide(tree, 'p_ibu0001', { includeSpouses: false }))).toEqual(
      sorted(['p_ibu0001', 'p_anak001']),
    );
  });

  it('includes cousins and nephews via ancestors', () => {
    const t = buildTree(
      [['gp'], ['p1'], ['p2'], ['me'], ['cousin'], ['inlaw']],
      [parent('gp', 'p1'), parent('gp', 'p2'), parent('p1', 'me'), parent('p2', 'cousin'), spouse('p2', 'inlaw')],
    );
    expect(sorted(familySide(t, 'me', { includeSpouses: false }))).toEqual(sorted(['gp', 'p1', 'p2', 'me', 'cousin']));
    expect(familySide(t, 'me').has('inlaw')).toBe(true);
  });

  it('returns an empty set for unknown ids', () => {
    expect(familySide(tree, 'nobody').size).toBe(0);
  });
});
