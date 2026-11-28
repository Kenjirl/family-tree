import { describe, expect, it } from 'vitest';
import { parentsOf, siblingsOf, spousesOf } from '../src/graph/queries';
import { ValidationError } from '../src/model/errors';
import { updateRelation } from '../src/model/ops';
import { addRelatives, relativeCandidates, relativeProblem, type RelativeOptions, type RelativeRole } from '../src/model/relatives';
import { buildBigTree } from '../src/dev/bigTree';
import type { FamilyTree } from '../src/model/types';
import { compareNames, matchesQuery } from '../src/model/text';
import { siblingTags } from '../src/ui/labels';
import { buildTree, parent, sampleTree, spouse } from './helpers';

const newP = (name: string, gender: 'L' | 'P' | 'X' = 'X') => ({ kind: 'new' as const, person: { name, gender } });
const existing = (id: string) => ({ kind: 'existing' as const, id });
const byName = (tree: ReturnType<typeof sampleTree>, name: string) => tree.persons.find((p) => p.name === name)!.id;

describe('addRelatives', () => {
  it('adds several children at once with the spouse as co-parent', () => {
    const base = sampleTree();
    const { tree, personIds } = addRelatives(base, 'p_anak001', 'spouse', [newP('Sari', 'P')]);
    const sari = personIds[0]!;
    expect(spousesOf(tree, 'p_anak001')).toEqual([sari]);

    const result = addRelatives(tree, 'p_anak001', 'child', [newP('Dika'), newP('Dina')], { coParentId: sari });
    expect(result.personIds).toHaveLength(2);
    for (const child of result.personIds) {
      expect(parentsOf(result.tree, child).sort()).toEqual(['p_anak001', sari].sort());
    }
  });

  it('adds a child without co-parent and with a parent kind', () => {
    const { tree, personIds } = addRelatives(sampleTree(), 'p_paman01', 'child', [newP('Angkat')], {
      parentKind: 'adopted',
    });
    const rel = tree.relations.find((r) => r.to === personIds[0]);
    expect(rel).toMatchObject({ type: 'parent', from: 'p_paman01', kind: 'adopted' });
  });

  it('adds a second parent and makes them spouse of the existing parent', () => {
    const base = buildTree([['ayah', 'L'], ['anak']], [parent('ayah', 'anak')]);
    const { tree, personIds } = addRelatives(base, 'anak', 'parent', [newP('Ibu', 'P')], {
      spouseOfExistingParent: true,
    });
    expect(parentsOf(tree, 'anak')).toHaveLength(2);
    expect(spousesOf(tree, 'ayah')).toEqual(personIds);
  });

  it('does not duplicate an existing spouse relation', () => {
    const base = buildTree([['ayah', 'L'], ['ibu', 'P'], ['anak']], [parent('ayah', 'anak'), spouse('ayah', 'ibu')]);
    const { tree } = addRelatives(base, 'anak', 'parent', [existing('ibu')], { spouseOfExistingParent: true });
    expect(tree.relations.filter((r) => r.type === 'spouse')).toHaveLength(1);
  });

  it('adds a sibling as a child of the same parents when parents are recorded', () => {
    const base = sampleTree();
    const { tree, personIds } = addRelatives(base, 'p_ayah001', 'sibling', [newP('Wati', 'P')]);
    const wati = personIds[0]!;
    expect(parentsOf(tree, wati).sort()).toEqual(['p_kakek01', 'p_nenek01']);
    expect(tree.relations.some((r) => r.type === 'sibling' && (r.from === wati || r.to === wati))).toBe(false);
    expect(siblingsOf(tree, 'p_ayah001').find((s) => s.id === wati)?.type).toBe('full');
  });

  it('adds a manual sibling only when no parents are recorded', () => {
    const { tree, personIds } = addRelatives(sampleTree(), 'p_kakek01', 'sibling', [newP('Umar', 'L')]);
    const rel = tree.relations.find((r) => r.type === 'sibling' && [r.from, r.to].includes(personIds[0]!));
    expect(rel).toBeDefined();
  });

  it('is atomic: a failing step leaves nothing behind', () => {
    const base = sampleTree();
    expect(() => addRelatives(base, 'p_anak001', 'parent', [newP('Ketiga')])).toThrow(ValidationError);
    expect(base.persons).toHaveLength(7);
  });

  it('rejects an empty name for a new person', () => {
    expect(() => addRelatives(sampleTree(), 'p_anak001', 'spouse', [newP('  ')])).toThrow(/Nama/);
  });
});

describe('relativeCandidates', () => {
  it('disables choices that would create a cycle, with the reason', () => {
    const tree = sampleTree();
    const candidates = relativeCandidates(tree, 'p_ayah001', 'child');
    const ahmad = candidates.find((c) => c.id === 'p_kakek01')!;
    expect(ahmad.reason).toMatch(/siklus/);
    expect(candidates.some((c) => c.id === 'p_ayah001')).toBe(false);
    expect(candidates.find((c) => c.id === 'p_kakaknk')!.reason).toBeNull();
  });

  it('disables existing spouses as duplicates', () => {
    const candidates = relativeCandidates(sampleTree(), 'p_ayah001', 'spouse');
    expect(candidates.find((c) => c.id === 'p_ibu0001')!.reason).toMatch(/sudah ada/);
  });
});

describe('updateRelation', () => {
  it('changes spouse status and parent kind', () => {
    let tree = updateRelation(sampleTree(), 'r_1', { status: 'widowed' });
    expect(tree.relations.find((r) => r.id === 'r_1')?.status).toBe('widowed');
    tree = updateRelation(tree, 'r_2', { kind: 'adopted' });
    expect(tree.relations.find((r) => r.id === 'r_2')?.kind).toBe('adopted');
  });

  it('rejects a third biological parent', () => {
    let tree = buildTree([['a'], ['b'], ['c'], ['x']], [parent('a', 'x'), parent('b', 'x'), parent('c', 'x', 'step')]);
    const stepId = tree.relations.find((r) => r.from === 'c')!.id;
    expect(() => updateRelation(tree, stepId, { kind: 'biological' })).toThrow(/2 orang tua kandung/);
    tree = updateRelation(tree, stepId, { kind: 'adopted' });
    expect(tree.relations.find((r) => r.id === stepId)?.kind).toBe('adopted');
  });
});

describe('text helpers', () => {
  it('matches ignoring case and accents', () => {
    expect(matchesQuery('Élise Ahmad', 'elise')).toBe(true);
    expect(matchesQuery('Budi', 'BUD')).toBe(true);
    expect(matchesQuery('Budi', 'x')).toBe(false);
    expect(matchesQuery('Budi', '  ')).toBe(true);
  });

  it('sorts names A–Z case-insensitively', () => {
    expect(['budi', 'Andi', 'Ćandra'].sort(compareNames)).toEqual(['Andi', 'budi', 'Ćandra']);
  });
});

describe('siblingTags', () => {
  it('labels half-siblings by the shared parent', () => {
    const tree = buildTree(
      [['ayah', 'L'], ['ibu1', 'P'], ['ibu2', 'P'], ['a'], ['b']],
      [parent('ayah', 'a'), parent('ibu1', 'a'), parent('ayah', 'b'), parent('ibu2', 'b')],
    );
    const b = siblingsOf(tree, 'a').find((s) => s.id === 'b')!;
    expect(siblingTags(tree, 'a', b)).toEqual(['seayah']);
  });

  it('marks manual siblings', () => {
    const tree = sampleTree();
    const hasan = siblingsOf(tree, byName(tree, 'Ahmad')).find((s) => s.id === 'p_kakaknk')!;
    expect(siblingTags(tree, 'p_kakek01', hasan)).toEqual(['manual']);
  });
});

describe('relativeProblem matches a full addRelatives attempt', () => {
  const slow = (tree: FamilyTree, personId: string, role: RelativeRole, id: string, options: RelativeOptions) => {
    try {
      addRelatives(tree, personId, role, [existing(id)], options);
      return null;
    } catch (error) {
      if (error instanceof ValidationError) return error.message;
      throw error;
    }
  };

  it('for every person, role and option combination', () => {
    let big = buildBigTree(150, 7);
    big = { ...big, relations: [...big.relations, { id: 'rx1', type: 'parent', from: 'p_0003', to: 'p_0040', kind: 'step' }] };
    for (const tree of [sampleTree(), big]) {
      const ids = tree.persons.map((p) => p.id);
      const subjects = ids.filter((_, i) => i % 9 === 0);
      for (const personId of subjects) {
        const spouses = spousesOf(tree, personId);
        const optionSets: [RelativeRole, RelativeOptions][] = [
          ['spouse', {}],
          ['parent', { spouseOfExistingParent: true }],
          ['parent', { parentKind: 'adopted' }],
          ['child', {}],
          ['child', { parentKind: 'step' }],
          ...spouses.map((s): [RelativeRole, RelativeOptions] => ['child', { coParentId: s }]),
          ['sibling', {}],
        ];
        for (const [role, options] of optionSets) {
          for (const id of ids) {
            if (id === personId) continue;
            expect(relativeProblem(tree, personId, role, id, options), `${role} ${personId} ${id}`).toBe(
              slow(tree, personId, role, id, options),
            );
          }
        }
      }
    }
  });
});
