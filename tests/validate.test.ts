import { describe, expect, it } from 'vitest';
import type { FamilyTree, Relation } from '../src/model/types';
import { formatIssue, validateTree } from '../src/model/validate';
import { emptyTree, sampleTree } from './helpers';

function withData(persons: FamilyTree['persons'], relations: Relation[] = []): FamilyTree {
  return { ...emptyTree(), persons, relations };
}
const p = (id: string, extra: Partial<FamilyTree['persons'][number]> = {}) => ({
  id,
  name: id.toUpperCase(),
  gender: 'X' as const,
  ...extra,
});
const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe('validateTree', () => {
  it('accepts the sample tree without issues', () => {
    expect(validateTree(sampleTree())).toEqual({ errors: [], warnings: [] });
  });

  it('reports missing id/name and duplicate ids as errors', () => {
    const { errors } = validateTree(withData([p(''), p('a', { name: '' }), p('b'), p('b')]));
    expect(codes(errors)).toEqual(['person-missing-id', 'person-missing-name', 'person-duplicate-id']);
  });

  it('reports bad references, self relations and unknown types as errors', () => {
    const { errors } = validateTree(
      withData(
        [p('a'), p('b')],
        [
          { id: 'r1', type: 'parent', from: 'a', to: 'zz' },
          { id: 'r2', type: 'spouse', from: 'a', to: 'a' },
          { id: 'r3', type: 'cousin' as never, from: 'a', to: 'b' },
        ],
      ),
    );
    expect(codes(errors)).toEqual(['relation-missing-person', 'relation-self', 'relation-unknown-type']);
  });

  it('reports parent cycles with the path', () => {
    const { errors } = validateTree(
      withData(
        [p('a', { name: 'Ahmad' }), p('b', { name: 'Budi' })],
        [
          { id: 'r1', type: 'parent', from: 'a', to: 'b' },
          { id: 'r2', type: 'parent', from: 'b', to: 'a' },
        ],
      ),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]!.code).toBe('parent-cycle');
    expect(errors[0]!.message).toContain('Ahmad → Budi → Ahmad');
    expect(errors[0]!.location).toEqual({ source: 'Relasi', row: 2 });
  });

  it('warns on >2 biological parents, duplicates, redundant siblings and date problems', () => {
    const { errors, warnings } = validateTree({
      ...withData(
        [p('m', { birthDate: '1990' }), p('f'), p('x'), p('c', { birthDate: '1980' }), p('d', { birthDate: '2000', deathDate: '1999' })],
        [
          { id: 'r1', type: 'parent', from: 'm', to: 'c' },
          { id: 'r2', type: 'parent', from: 'f', to: 'c' },
          { id: 'r3', type: 'parent', from: 'x', to: 'c' },
          { id: 'r4', type: 'parent', from: 'm', to: 'd' },
          { id: 'r5', type: 'spouse', from: 'm', to: 'f' },
          { id: 'r6', type: 'spouse', from: 'f', to: 'm' },
          { id: 'r7', type: 'sibling', from: 'c', to: 'd' },
        ],
      ),
      positions: { ghost: { x: 0, y: 0 } },
    });
    expect(errors).toEqual([]);
    expect(codes(warnings).sort()).toEqual(
      [
        'person-death-before-birth',
        'relation-duplicate',
        'too-many-biological-parents',
        'child-born-before-parent',
        'relation-redundant-sibling',
        'position-unknown-person',
      ].sort(),
    );
  });

  it('warns on invalid gender and date formats', () => {
    const { warnings } = validateTree(withData([p('a', { gender: 'Q' as never, birthDate: '31/12/1940' })]));
    expect(codes(warnings)).toEqual(['person-invalid-gender', 'person-invalid-date']);
  });

  it('uses importer-supplied locations and formats them', () => {
    const { errors } = validateTree(withData([p('a', { name: '' })]), {
      locations: { persons: [{ source: 'Orang', row: 5 }] },
    });
    expect(formatIssue(errors[0]!)).toMatch(/^Orang, baris 5: /);
  });
});
