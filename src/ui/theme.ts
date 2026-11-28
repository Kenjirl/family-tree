import type { Gender } from '../model/types';

export interface GenderColors {
  fill: string;
  border: string;
  ink: string;
  /** Line between name and years inside a graph node. */
  divider: string;
}

export const theme = {
  background: '#ffffff',
  text: '#1c1917',
  textMuted: '#78716c',
  textFaint: '#a8a29e',
  accent: '#0f766e',
  edge: '#a8a29e',
  edgeMuted: '#d6d3d1',
  deceasedBorder: '#a8a29e',
  deceasedFill: '#f5f5f4',
  deceasedDivider: '#d6d3d1',
  gender: {
    L: { fill: '#e0f2fe', border: '#0284c7', ink: '#075985', divider: '#7dd3fc' },
    P: { fill: '#ffe4e6', border: '#e11d48', ink: '#9f1239', divider: '#fda4af' },
    X: { fill: '#f5f5f4', border: '#a8a29e', ink: '#57534e', divider: '#d6d3d1' },
  } satisfies Record<Gender, GenderColors>,
  clanBadge: { fill: '#f0fdfa', border: '#5eead4', text: '#115e59' }, // brand-50 / brand-300 / brand-800
  dimmedOpacity: 0.15,
  fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
} as const;

export type Theme = typeof theme;
