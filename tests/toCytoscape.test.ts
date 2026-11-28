import { describe, expect, it } from 'vitest';
import { lifespan, toCytoscape, type EdgeDef, type NodeDef } from '../src/graph/toCytoscape';
import { buildTree, parent, sampleTree, sibling, spouse } from './helpers';

const nodes = (els: ReturnType<typeof toCytoscape>) => els.filter((e): e is NodeDef => e.group === 'nodes');
const edges = (els: ReturnType<typeof toCytoscape>) => els.filter((e): e is EdgeDef => e.group === 'edges');
const edge = (els: ReturnType<typeof toCytoscape>, source: string, target: string) =>
  edges(els).find((e) => e.data.source === source && e.data.target === target);

describe('lifespan', () => {
  it('formats years', () => {
    expect(lifespan({ birthDate: '1940-05-01', deathDate: '2010' })).toBe('1940–2010');
    expect(lifespan({ birthDate: '1940' })).toBe('1940');
    expect(lifespan({ deathDate: '2010-01' })).toBe('?–2010');
    expect(lifespan({})).toBe('');
  });
});

describe('toCytoscape on the sample tree', () => {
  const els = toCytoscape(sampleTree());

  it('creates person nodes with gender/deceased classes and name labels', () => {
    const ahmad = nodes(els).find((n) => n.data.id === 'p_kakek01')!;
    expect(ahmad.classes).toBe('person gender-L lines-1 deceased');
    expect(ahmad.data.label).toBe('Ahmad');
    expect(els.find((e) => e.data.id === 'y:p_kakek01')).toMatchObject({
      classes: 'node-text years-label',
      data: { label: '1940–2010', owner: 'p_kakek01' },
    });
    expect(nodes(els).find((n) => n.data.id === 'p_kakaknk')!.data.label).toBe('Hasan');
  });

  it('creates a union per spouse pair with spouse edges and child edges from the union', () => {
    const union = 'u:p_kakek01:p_nenek01';
    expect(nodes(els).find((n) => n.data.id === union)).toMatchObject({ classes: 'union', data: { partners: ['p_kakek01', 'p_nenek01'] } });
    expect(edge(els, 'p_kakek01', union)?.classes).toBe('spouse-edge');
    expect(edge(els, 'p_nenek01', union)?.classes).toBe('spouse-edge');
    expect(edge(els, union, 'p_ayah001')?.classes).toBe('child-edge');
    expect(edge(els, union, 'p_paman01')?.classes).toBe('child-edge');
    expect(edge(els, 'p_kakek01', 'p_ayah001')).toBeUndefined();
  });

  it('adds manual sibling edges', () => {
    expect(edge(els, 'p_kakaknk', 'p_kakek01')?.classes).toBe('sibling-edge');
  });

  it('has unique element ids', () => {
    const ids = els.map((e) => e.data.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('toCytoscape special cases', () => {
  it('uses an implicit union for two parents without a spouse relation', () => {
    const els = toCytoscape(buildTree([['b'], ['a'], ['c']], [parent('b', 'c'), parent('a', 'c')]));
    expect(nodes(els).find((n) => n.data.id === 'ui:a:b')?.classes).toBe('union implicit');
    expect(edge(els, 'a', 'ui:a:b')?.classes).toBe('spouse-edge implicit');
    expect(edge(els, 'ui:a:b', 'c')?.classes).toBe('child-edge');
  });

  it('links a single parent directly', () => {
    const els = toCytoscape(buildTree([['a'], ['c']], [parent('a', 'c')]));
    expect(edge(els, 'a', 'c')?.classes).toBe('child-edge');
    expect(nodes(els).some((n) => n.classes.includes('union'))).toBe(false);
  });

  it('links adopted/step parents directly, bypassing the union', () => {
    const els = toCytoscape(
      buildTree(
        [['m'], ['f'], ['s'], ['c']],
        [spouse('m', 'f'), parent('m', 'c'), parent('f', 'c'), parent('s', 'c', 'step')],
      ),
    );
    expect(edge(els, 'u:f:m', 'c')?.classes).toBe('child-edge');
    expect(edge(els, 's', 'c')?.classes).toBe('child-edge step');
  });

  it('marks divorced unions', () => {
    let tree = buildTree([['a'], ['b']]);
    tree = { ...tree, relations: [{ id: 'r', type: 'spouse', from: 'a', to: 'b', status: 'divorced' }] };
    const els = toCytoscape(tree);
    expect(nodes(els).find((n) => n.data.id === 'u:a:b')?.classes).toBe('union divorced');
    expect(edge(els, 'a', 'u:a:b')?.classes).toBe('spouse-edge divorced');
  });

  it('never leaks union nodes into the tree', () => {
    const tree = buildTree([['a'], ['b'], ['c']], [spouse('a', 'b'), sibling('a', 'c')]);
    const before = structuredClone(tree);
    toCytoscape(tree);
    expect(tree).toEqual(before);
  });
});

describe('marga badge nodes', () => {
  it('adds a badge node only for persons with a marga', async () => {
    const { toCytoscape: map, clanBadgeId: badgeId } = await import('../src/graph/toCytoscape');
    const { sampleTree: sample } = await import('./helpers');
    const tree = sample();
    tree.persons = tree.persons.map((p) => (p.id === 'p_ibu0001' ? { ...p, clan: undefined } : p));
    const els = map(tree);
    const badge = els.find((e) => e.data.id === badgeId('p_kakek01'));
    expect(badge).toMatchObject({ classes: 'node-text clan-badge', data: { label: 'Harahap', owner: 'p_kakek01' } });
    expect(els.some((e) => e.data.id === badgeId('p_ibu0001'))).toBe(false);
  });
});

describe('node label layout', () => {
  // 1 px per character keeps the expectations readable.
  const measure = (t: string) => t.length;

  it('wraps a name into at most two lines', async () => {
    const { wrapName } = await import('../src/graph/toCytoscape');
    expect(wrapName('Siti', 10, measure)).toEqual(['Siti', '']);
    expect(wrapName('Benedict Kenjiro Lehot', 16, measure)).toEqual(['Benedict Kenjiro', 'Lehot']);
    expect(wrapName('Aa Bb Cc Dd Ee Ff', 5, measure)).toEqual(['Aa Bb', 'Cc D…']);
    expect(wrapName('Abcdefghij', 4, measure)).toEqual(['Abcd', 'efg…']);
  });

  it('makes a node taller for a two-line name', async () => {
    const { toCytoscape: map } = await import('../src/graph/toCytoscape');
    const { nodeHeight } = await import('../src/graph/placement');
    const person = (id: string, name: string) => ({ id, name, gender: 'X' as const });
    const tree = { ...sampleTree(), persons: [person('p_a', 'Siti'), person('p_b', 'Benedict Kenjiro Lehot')], relations: [] };
    const [a, b] = map(tree, (t) => t.length * 7.2);
    expect(a).toMatchObject({ classes: expect.stringContaining('lines-1'), data: { h: nodeHeight(1) } });
    expect(b).toMatchObject({ classes: expect.stringContaining('lines-2'), data: { h: nodeHeight(2) } });
    expect(nodeHeight(2)).toBeGreaterThan(nodeHeight(1));
  });

  it('labels the node with the wrapped name only', async () => {
    const { personLabel } = await import('../src/graph/toCytoscape');
    const p = { id: 'p_x', name: 'Benedict Kenjiro Lehot', gender: 'L', birthDate: '2002' } as const;
    expect(personLabel(p, (t) => t.length * 7.2)).toBe('Benedict Kenjiro\nLehot');
  });

  it('shortens the marga so it leaves room for the years', async () => {
    const { clanBadge } = await import('../src/graph/toCytoscape');
    const { NODE_TEXT_WIDTH } = await import('../src/graph/placement');
    const p = { id: 'p_x', name: 'X', gender: 'L', clan: 'Lehot' } as const;
    expect(clanBadge(p, measure).label).toBe('Lehot');
    const long = clanBadge({ ...p, clan: 'A'.repeat(200), birthDate: '2002' }, measure);
    expect(long.label.endsWith('…')).toBe(true);
    expect(long.w).toBeLessThan(NODE_TEXT_WIDTH);
  });
});
