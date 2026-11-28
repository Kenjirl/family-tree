import { clanBadgePosition } from '../src/graph/placement';
import { describe, expect, it } from 'vitest';
import { computeHighlight } from '../src/graph/highlight';
import { createGraphView } from '../src/graph/render';
import { createStore } from '../src/model/store';
import { buildTree, parent, sampleTree } from './helpers';

const AHMAD_SITI = 'u:p_kakek01:p_nenek01';
const BUDI_RINA = 'u:p_ayah001:p_ibu0001';

describe('computeHighlight (§6 examples)', () => {
  it('Budi with spouses: his side plus Rina, all unions and edges between them', () => {
    const { persons, elements } = computeHighlight(sampleTree(), 'p_ayah001', { includeSpouses: true });
    expect([...persons].sort()).toEqual(
      ['p_ayah001', 'p_kakek01', 'p_nenek01', 'p_paman01', 'p_kakaknk', 'p_anak001', 'p_ibu0001'].sort(),
    );
    for (const id of [AHMAD_SITI, BUDI_RINA, `e:${BUDI_RINA}:p_anak001`, `e:${AHMAD_SITI}:p_paman01`, 'e:r_9']) {
      expect(elements.has(id)).toBe(true);
    }
  });

  it('Budi without spouses: Rina is dimmed, union to Andi stays lit via Budi + child', () => {
    const { persons, elements } = computeHighlight(sampleTree(), 'p_ayah001', { includeSpouses: false });
    expect(persons.has('p_ibu0001')).toBe(false);
    expect(elements.has('p_ibu0001')).toBe(false);
    expect(elements.has(BUDI_RINA)).toBe(true);
    expect(elements.has(`e:${BUDI_RINA}:p_ayah001`)).toBe(true);
    expect(elements.has(`e:${BUDI_RINA}:p_ibu0001`)).toBe(false);
  });

  it("Rina: Ahmad's family is not lit, except Budi as spouse and Andi as descendant", () => {
    const { persons, elements } = computeHighlight(sampleTree(), 'p_ibu0001', { includeSpouses: true });
    expect([...persons].sort()).toEqual(['p_ayah001', 'p_anak001', 'p_ibu0001'].sort());
    expect(elements.has(AHMAD_SITI)).toBe(false);
    expect(elements.has('p_kakek01')).toBe(false);
  });

  it('lights a union with one partner in the side only when a child is too', () => {
    const tree = buildTree([['a'], ['b'], ['c']], [parent('a', 'c'), parent('b', 'c')]);
    expect(computeHighlight(tree, 'c', { includeSpouses: false }).elements.has('ui:a:b')).toBe(true);
  });
});

describe('graph view highlight (headless)', () => {
  it('dims everything outside the side and clears on deselect', () => {
    const view = createGraphView(createStore(sampleTree()));
    view.select('p_ibu0001', { includeSpouses: true });
    const dimmed = (id: string) => view.cy.getElementById(id).hasClass('dimmed');
    expect(view.cy.getElementById('p_ibu0001').hasClass('selected')).toBe(true);
    expect(dimmed('p_kakek01')).toBe(true);
    expect(dimmed('p_ayah001')).toBe(false);
    expect(dimmed(AHMAD_SITI)).toBe(true);

    view.select(null);
    expect(view.cy.elements('.dimmed').length).toBe(0);
    expect(view.cy.elements('.selected').length).toBe(0);
    view.destroy();
  });

  it('re-applies the highlight after a data change', () => {
    const store = createStore(sampleTree());
    const view = createGraphView(store);
    view.select('p_ibu0001', { includeSpouses: true });
    store.apply((t) => ({ ...t, persons: [...t.persons, { id: 'p_new', name: 'Baru', gender: 'X' }] }));
    expect(view.cy.getElementById('p_new').hasClass('dimmed')).toBe(true);
    view.destroy();
  });
});

describe('marga badges in the graph', () => {
  it('a badge is lit/dimmed with its person and follows it when moved', () => {
    const view = createGraphView(createStore(sampleTree()));
    const person = view.cy.getElementById('p_ayah001');
    const badge = view.cy.getElementById('b:p_ayah001');
    expect(badge.position()).toEqual(clanBadgePosition(person.position(), badge.data('w'), person.data('h')));
    person.position({ x: 1234, y: 567 });
    expect(badge.position()).toEqual(clanBadgePosition({ x: 1234, y: 567 }, badge.data('w'), person.data('h')));
    view.select('p_ibu0001', { includeSpouses: true });
    expect(badge.hasClass('dimmed')).toBe(false); // Budi is Rina's spouse
    expect(view.cy.getElementById('b:p_kakek01').hasClass('dimmed')).toBe(true);
    view.destroy();
  });
});
