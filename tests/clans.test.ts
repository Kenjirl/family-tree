import { describe, expect, it } from 'vitest';
import { clanChoices, groupByClan, lastUsedClan, listClans } from '../src/model/clans';
import { addPerson, updatePerson } from '../src/model/ops';
import { emptyTree, sampleTree } from './helpers';

describe('marga helpers', () => {
  it('lists distinct marga A–Z, ignoring case/accent variants', () => {
    let tree = sampleTree();
    tree = addPerson(tree, { id: 'x', name: 'X', gender: 'X', clan: 'harahap' });
    tree = addPerson(tree, { id: 'y', name: 'Y', gender: 'X', clan: 'Ṡimatupang' });
    expect(listClans(tree)).toEqual(['Harahap', 'Lubis', 'Ṡimatupang', 'Siregar']);
  });

  it('the last used marga is the most recently added person with one', () => {
    let tree = sampleTree();
    expect(lastUsedClan(tree)).toBe('Harahap'); // Hasan is last in the sample
    tree = addPerson(tree, { id: 'x', name: 'X', gender: 'X', clan: 'Lehot' });
    tree = addPerson(tree, { id: 'y', name: 'Y', gender: 'X' });
    expect(lastUsedClan(tree)).toBe('Lehot');
    expect(clanChoices(tree)).toEqual({ recent: 'Lehot', others: ['Harahap', 'Lubis', 'Siregar'] });
    expect(clanChoices(emptyTree())).toEqual({ recent: null, others: [] });
    // unsaved marga from the same form are offered once, A–Z
    expect(clanChoices(tree, ['Nasution', 'lubis', null, 'Nasution'])).toEqual({
      recent: 'Lehot',
      others: ['Harahap', 'Lubis', 'Nasution', 'Siregar'],
    });
  });

  it('groups persons with the same marga first, both groups A–Z', () => {
    const people = [
      { name: 'Rina', clan: 'Siregar' },
      { name: 'budi', clan: 'Harahap' },
      { name: 'Andi', clan: 'harahap' },
      { name: 'Ani' },
    ];
    const { same, others } = groupByClan(people, 'Harahap');
    expect(same.map((p) => p.name)).toEqual(['Andi', 'budi']);
    expect(others.map((p) => p.name)).toEqual(['Ani', 'Rina']);
    expect(groupByClan(people, undefined).same).toEqual([]);
  });

  it('ops trim marga and drop it when empty', () => {
    let tree = addPerson(emptyTree(), { id: 'a', name: 'Kenji Lehot', gender: 'L', clan: '  Lehot  ' });
    expect(tree.persons[0]).toEqual({ id: 'a', name: 'Kenji Lehot', gender: 'L', clan: 'Lehot' });
    tree = updatePerson(tree, 'a', { clan: '' });
    expect(tree.persons[0]!.clan).toBeUndefined();
  });
});
