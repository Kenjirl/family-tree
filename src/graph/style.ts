import type { NodeSingular, StylesheetJson } from 'cytoscape';
import { theme } from '../ui/theme';
import {
  BADGE_FONT_SCALE,
  BADGE_HEIGHT,
  YEARS_FONT_SCALE,
  NODE_FONT_SIZE,
  NODE_FONT_WEIGHT,
  DIVIDER_FROM_BOTTOM,
  MAX_NAME_LINES,
  NAME_TOP,
  nodeHeight,
  NODE_PAD_X,
  NODE_WIDTH,
  UNION_SIZE,
} from './placement';
/** Solid fill with a 1px horizontal divider, drawn as a hard-stop gradient (positions per line count). */
function dividedFill(fill: string, line: string) {
  return {
    'background-color': fill,
    'background-fill': 'linear-gradient' as const,
    'background-gradient-direction': 'to-bottom' as const,
    'background-gradient-stop-colors': [fill, fill, line, line, fill, fill],
  };
}

/** Divider position for a node whose name has `lines` lines (height and name offset come from data). */
function lineRule(lines: number) {
  const h = nodeHeight(lines);
  const pct = (px: number) => `${((px / h) * 100).toFixed(2)}%`;
  const at = pct(h - DIVIDER_FROM_BOTTOM);
  const below = pct(h - DIVIDER_FROM_BOTTOM + 1);
  return {
    selector: `node.person.lines-${lines}`,
    style: {
      'background-gradient-stop-positions': ['0%', at, at, below, below, '100%'],
    },
  };
}

export function graphStyle(): StylesheetJson {
  const genderRules = (['L', 'P', 'X'] as const).map((g) => ({
    selector: `node.gender-${g}`,
    style: { ...dividedFill(theme.gender[g].fill, theme.gender[g].divider), 'border-color': theme.gender[g].border },
  }));

  return [
    {
      selector: 'node.person',
      style: {
        shape: 'round-rectangle',
        'corner-radius': '10',
        width: NODE_WIDTH,
        // Both from data so they change in the same update as the label; a class-driven change
        // left Cytoscape drawing the new label from a stale texture.
        height: 'data(h)',
        'text-margin-y': (node: NodeSingular) => -((node.data('h') as number) - NAME_TOP),
        'border-width': 1.5,
        label: 'data(label)',
        'text-wrap': 'wrap',
        // Lines are pre-wrapped in toCytoscape; this only guards against a measuring mismatch.
        'text-max-width': `${NODE_WIDTH}px`,
        // Anchored outside the bottom-right corner and pulled back to the top-left with margins:
        // Cytoscape's '*-inside' alignments crop multi-line labels in its label texture cache.
        'text-valign': 'bottom',
        'text-halign': 'right',
        'text-justification': 'left',
        'text-margin-x': -(NODE_WIDTH - NODE_PAD_X),
        'font-family': theme.fontFamily,
        'font-size': NODE_FONT_SIZE,
        'min-zoomed-font-size': 6,
        'font-weight': NODE_FONT_WEIGHT,
        'line-height': 1.45,
        color: theme.text,
        'transition-property': 'opacity, border-width, outline-width',
        'transition-duration': 150,
      },
    },
    ...genderRules,
    ...Array.from({ length: MAX_NAME_LINES }, (_, i) => lineRule(i + 1)),
    {
      selector: 'node.deceased',
      style: {
        ...dividedFill(theme.deceasedFill, theme.deceasedDivider),
        'border-color': theme.deceasedBorder,
        'border-style': 'double',
        'border-width': 4,
        color: theme.textMuted,
      },
    },
    {
      // Footer text: a point at the footer's edge with the label hanging off it.
      selector: 'node.node-text',
      style: {
        width: 1,
        height: 1,
        'background-opacity': 0,
        'border-width': 0,
        label: 'data(label)',
        'font-family': theme.fontFamily,
        'text-valign': 'center',
        'min-zoomed-font-size': 6,
        'z-index': 20,
        events: 'no',
      },
    },
    {
      // Marga pill, right-aligned in the footer row.
      selector: 'node.clan-badge',
      style: {
        shape: 'round-rectangle',
        'corner-radius': `${BADGE_HEIGHT / 2}`,
        width: 'data(w)',
        height: BADGE_HEIGHT,
        'background-color': theme.clanBadge.fill,
        'background-opacity': 1,
        'border-width': 1,
        'border-color': theme.clanBadge.border,
        'font-size': NODE_FONT_SIZE * BADGE_FONT_SCALE,
        'font-weight': NODE_FONT_WEIGHT,
        color: theme.clanBadge.text,
        'text-halign': 'center',
      },
    },
    {
      // A point at the footer's left edge; the years hang to its right, left-aligned.
      selector: 'node.years-label',
      style: {
        'font-size': NODE_FONT_SIZE * YEARS_FONT_SCALE,
        'font-weight': 400,
        color: theme.textFaint,
        'text-halign': 'right',
      },
    },
    {
      selector: 'node.union',
      style: {
        shape: 'ellipse',
        width: UNION_SIZE,
        height: UNION_SIZE,
        'background-color': theme.edge,
        'border-width': 2,
        'border-color': theme.background,
        events: 'no',
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.6,
        'line-color': theme.edge,
        'curve-style': 'taxi',
        'taxi-direction': 'downward',
        'taxi-radius': 10,
        'transition-property': 'opacity',
        'transition-duration': 150,
      },
    },
    {
      selector: 'edge.child-edge',
      style: { 'target-arrow-shape': 'triangle', 'target-arrow-color': theme.edge, 'arrow-scale': 0.7 },
    },
    {
      selector: 'edge.spouse-edge',
      style: { 'curve-style': 'taxi', 'taxi-direction': 'downward', 'taxi-turn': '100%' },
    },
    {
      selector: 'edge.implicit, edge.adopted, edge.step',
      style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] },
    },
    {
      selector: 'node.union.implicit',
      style: { 'background-color': theme.edgeMuted },
    },
    {
      selector: 'edge.divorced, edge.widowed',
      style: { 'line-color': theme.edgeMuted },
    },
    {
      selector: 'edge.divorced',
      style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] },
    },
    {
      selector: 'edge.sibling-edge',
      style: {
        'curve-style': 'unbundled-bezier',
        'line-style': 'dashed',
        'line-dash-pattern': [3, 4],
        'line-color': theme.edge,
      },
    },
    {
      selector: 'node.person.selected',
      style: {
        'border-width': 2.5,
        'border-color': theme.accent,
        'border-style': 'solid',
        'outline-width': 5,
        'outline-color': theme.accent,
        'outline-opacity': 0.22,
        'outline-offset': 1,
      },
    },
    { selector: '.dimmed', style: { opacity: theme.dimmedOpacity } },
  ];
}
