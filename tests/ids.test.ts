import { describe, expect, it } from 'vitest';
import { newPersonId, newRelationId } from '../src/model/ids';

describe('ids', () => {
  it('uses the p_/r_ prefix plus 8 chars', () => {
    expect(newPersonId()).toMatch(/^p_[0-9a-f]{8}$/);
    expect(newRelationId()).toMatch(/^r_[0-9a-f]{8}$/);
  });

  it('avoids existing ids', () => {
    let calls = 0;
    const existing = { has: () => ++calls < 3 };
    expect(newPersonId(existing)).toMatch(/^p_/);
    expect(calls).toBe(3);
  });
});
