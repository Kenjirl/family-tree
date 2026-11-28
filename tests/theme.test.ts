import { describe, expect, it } from 'vitest';
import { theme } from '../src/ui/theme';

const HEX = /^#[0-9a-f]{6}$/i;

describe('theme', () => {
  it('defines colors for every gender', () => {
    expect(Object.keys(theme.gender).sort()).toEqual(['L', 'P', 'X']);
  });

  it('uses valid 6-digit hex colors', () => {
    const colors = [
      theme.background,
      theme.text,
      theme.textMuted,
      theme.accent,
      theme.edge,
      theme.edgeMuted,
      theme.deceasedBorder,
      ...Object.values(theme.gender).flatMap((g) => [g.fill, g.border]),
    ];
    for (const c of colors) expect(c).toMatch(HEX);
  });
});
