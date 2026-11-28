import { describe, expect, it } from 'vitest';
import { createGraphView } from '../src/graph/render';
import { addPerson, addRelation, clearPositions, setPositions } from '../src/model/ops';
import { createStore } from '../src/model/store';
import { sampleTree } from './helpers';

const pos = (view: ReturnType<typeof createGraphView>, id: string) => view.cy.getElementById(id).position();
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('graph view (headless)', () => {
  it('lays out the sample: spouses side by side, children under the union', () => {
    const view = createGraphView(createStore(sampleTree()));
    const ahmad = pos(view, 'p_kakek01');
    const siti = pos(view, 'p_nenek01');
    const union = pos(view, 'u:p_kakek01:p_nenek01');
    const budi = pos(view, 'p_ayah001');
    expect(ahmad.y).toBe(siti.y);
    expect(Math.abs(ahmad.x - siti.x)).toBeLessThan(250);
    expect(union.x).toBeCloseTo((ahmad.x + siti.x) / 2);
    expect(union.y).toBeGreaterThan(ahmad.y);
    expect(budi.y).toBeGreaterThan(union.y);
    expect(pos(view, 'p_anak001').x).toBeCloseTo(pos(view, 'u:p_ayah001:p_ibu0001').x, 0);
    view.destroy();
  });

  it('uses stored positions (preset) when available', () => {
    let tree = sampleTree();
    const positions = Object.fromEntries(tree.persons.map((p, i) => [p.id, { x: i * 200, y: i * 10 }]));
    tree = setPositions(tree, positions);
    const view = createGraphView(createStore(tree));
    for (const [id, p] of Object.entries(positions)) expect(pos(view, id)).toEqual(p);
    view.destroy();
  });

  it('writes drag results back; the first drag stores all positions', async () => {
    const store = createStore(sampleTree());
    const view = createGraphView(store);
    const node = view.cy.getElementById('p_anak001');
    node.position({ x: 999, y: 555 });
    node.emit('dragfree');
    await tick();
    expect(store.dirtySinceExport).toBe(true);
    expect(store.tree.positions?.p_anak001).toEqual({ x: 999, y: 555 });
    expect(Object.keys(store.tree.positions ?? {}).sort()).toEqual(store.tree.persons.map((p) => p.id).sort());
    const union = pos(view, 'u:p_ayah001:p_ibu0001');
    expect(union.x).toBeCloseTo((pos(view, 'p_ayah001').x + pos(view, 'p_ibu0001').x) / 2);
    view.destroy();
  });

  it('adds new persons incrementally near their relatives without moving others', () => {
    const store = createStore(sampleTree());
    const view = createGraphView(store);
    const before = { ...pos(view, 'p_kakek01') };
    store.apply((t) => addPerson(t, { id: 'p_new', name: 'Baru', gender: 'P' }));
    store.apply((t) => addRelation(t, { id: 'r_new', type: 'parent', from: 'p_anak001', to: 'p_new' }));
    expect(pos(view, 'p_kakek01')).toEqual(before);
    expect(view.cy.getElementById('p_new').nonempty()).toBe(true);
    expect(view.cy.getElementById('e:r_new').nonempty()).toBe(true);
    view.destroy();
  });

  it('tidy re-runs the layout after positions are cleared', async () => {
    let tree = sampleTree();
    tree = setPositions(tree, Object.fromEntries(tree.persons.map((p) => [p.id, { x: 0, y: 0 }])));
    const store = createStore(tree);
    const view = createGraphView(store);
    store.apply(clearPositions);
    await view.tidy({ animate: false });
    expect(store.tree.positions).toBeUndefined();
    expect(pos(view, 'p_ayah001').y).toBeGreaterThan(pos(view, 'p_kakek01').y);
    view.destroy();
  });
});
