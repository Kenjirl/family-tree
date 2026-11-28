import cytoscape, { type Core, type NodeSingular } from 'cytoscape';
import dagre, { type DagreLayoutOptions } from 'cytoscape-dagre';
import { setPositions } from '../model/ops';
import type { Store } from '../model/store';
import type { FamilyTree, Position } from '../model/types';
import { computeHighlight } from './highlight';
import { getIndex } from './index';
import type { FamilySideOptions } from './queries';
import {
  clanBadgePosition,
  yearsLabelPosition,
  NODE_FONT_SIZE,
  NODE_FONT_WEIGHT,
  NODE_SEP,
  placeNew,
  RANK_SEP,
  unionPosition,
} from './placement';
import { theme } from '../ui/theme';
import { graphStyle } from './style';
import { clanBadgeId, yearsLabelId, estimateTextWidth, type MeasureText, toCytoscape } from './toCytoscape';

cytoscape.use(dagre);

let svgExtension: Promise<void> | undefined;
function loadSvgExtension(): Promise<void> {
  svgExtension ??= import('cytoscape-svg').then((mod) => {
    cytoscape.use(mod.default as Parameters<typeof cytoscape.use>[0]);
  });
  return svgExtension;
}

/** Measures node label text with the real font; falls back to an estimate without a canvas (tests). */
function createMeasure(): MeasureText {
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return estimateTextWidth;
  ctx.font = `${NODE_FONT_WEIGHT} ${NODE_FONT_SIZE}px ${theme.fontFamily}`;
  const cache = new Map<string, number>();
  return (text) => {
    let w = cache.get(text);
    if (w === undefined) cache.set(text, (w = ctx.measureText(text).width));
    return w;
  };
}

const ANIMATE_LIMIT = 200;
const FIT_PADDING = 40;
const MAX_FIT_ZOOM = 1.5;

export interface GraphView {
  cy: Core;
  tidy(opts?: { animate?: boolean }): Promise<void>;
  fit(): void;
  select(id: string | null, opts?: FamilySideOptions): void;
  zoomBy(factor: number): void;
  center(id: string): void;
  reveal(ids: string[]): void;
  exportPng(): Promise<Uint8Array>;
  exportSvg(): Promise<string>;
  destroy(): void;
}

export interface GraphViewOptions {
  container?: HTMLElement;
  onTap?: (id: string | null) => void;
}

export function createGraphView(store: Store, options: GraphViewOptions = {}): GraphView {
  const cy = cytoscape({
    container: options.container,
    headless: !options.container,
    styleEnabled: true,
    style: graphStyle(),
    minZoom: 0.1,
    maxZoom: 3,
    boxSelectionEnabled: false,
    autounselectify: true,
  });

  const measure = createMeasure();
  const persons = () => cy.nodes('.person');
  const personIds = (): string[] => persons().map((n) => n.id());

  const snapUnion = (union: NodeSingular) => {
    const partners = union.data('partners') as [string, string] | undefined;
    if (!partners) return;
    const a = cy.getElementById(partners[0]);
    const b = cy.getElementById(partners[1]);
    if (a.empty() || b.empty()) return;
    union.position(unionPosition(a.position(), b.position()));
  };
  const snapBadge = (person: NodeSingular) => {
    const pos = person.position();
    const h = person.data('h') as number;
    const badge = cy.getElementById(clanBadgeId(person.id()));
    if (badge.nonempty()) badge.position(clanBadgePosition(pos, badge.data('w') as number, h));
    const years = cy.getElementById(yearsLabelId(person.id()));
    if (years.nonempty()) years.position(yearsLabelPosition(pos, h));
  };
  const snapAllUnions = () => {
    cy.nodes('.union').forEach((u) => snapUnion(u));
    persons().forEach((p) => snapBadge(p));
  };

  // Keep union nodes centered under their partners.
  cy.on('position', 'node.person', (event) => {
    snapBadge(event.target as NodeSingular);
    (event.target as NodeSingular)
      .connectedEdges('.spouse-edge')
      .targets('.union')
      .forEach((u) => snapUnion(u));
  });

  const fit = () => {
    if (cy.elements().empty()) return;
    cy.fit(undefined, FIT_PADDING);
    if (cy.zoom() > MAX_FIT_ZOOM) {
      cy.zoom(MAX_FIT_ZOOM);
      cy.center();
    }
  };

  const runDagre = (animate: boolean): Promise<void> => {
    const opts: DagreLayoutOptions = {
      name: 'dagre',
      rankDir: 'TB',
      nodeSep: NODE_SEP,
      rankSep: RANK_SEP,
      fit: false,
      animate,
      animationDuration: 300,
      animateFilter: (node) => !node.hasClass('union') && !node.hasClass('node-text'),
    };
    const layout = cy.elements().not('.sibling-edge, .node-text').layout(opts);
    return new Promise((resolve) => {
      layout.one('layoutstop', () => {
        snapAllUnions();
        fit();
        resolve();
      });
      layout.run();
    });
  };

  const applyPositions = (tree: FamilyTree, onlyNew?: Set<string>) => {
    const saved = tree.positions ?? {};
    const placed = new Map<string, Position>();
    const missing: string[] = [];
    persons().forEach((node) => {
      const id = node.id();
      const pos = saved[id];
      if (pos) {
        const cur = node.position();
        if (Math.abs(cur.x - pos.x) > 0.5 || Math.abs(cur.y - pos.y) > 0.5) node.position({ ...pos });
        placed.set(id, pos);
      } else if (onlyNew && !onlyNew.has(id)) {
        placed.set(id, { ...node.position() });
      } else {
        missing.push(id);
      }
    });
    for (const [id, pos] of placeNew(tree, placed, missing)) cy.getElementById(id).position(pos);
    snapAllUnions();
  };

  // Large graphs: no transitions; pan/zoom uses a cached texture without edges.
  let transitions = true;
  const setTransitions = (on: boolean) => {
    transitions = on;
    cy.style().selector('node, edge').style('transition-duration', on ? 150 : 0).update();
  };

  const tuneForSize = (personCount: number) => {
    const large = personCount > ANIMATE_LIMIT;
    const r = (cy as unknown as { renderer?: () => { textureOnViewport?: boolean; hideEdgesOnViewport?: boolean } }).renderer?.();
    if (r) {
      r.textureOnViewport = large;
      r.hideEdgesOnViewport = large;
    }
    setTransitions(!large);
  };

  const fullRender = (tree: FamilyTree) => {
    tuneForSize(tree.persons.length);
    cy.batch(() => {
      cy.elements().remove();
      cy.add(toCytoscape(tree, measure));
    });
    const hasAnyPosition = personIds().some((id) => tree.positions?.[id] !== undefined);
    if (hasAnyPosition) {
      applyPositions(tree);
      fit();
    } else {
      void runDagre(false);
    }
  };

  const incrementalRender = (tree: FamilyTree) => {
    const defs = toCytoscape(tree, measure);
    const wanted = new Set(defs.map((d) => d.data.id));
    const added = new Set<string>();
    cy.batch(() => {
      cy.elements()
        .filter((el) => !wanted.has(el.id()))
        .remove();
      for (const def of defs) {
        const existing = cy.getElementById(def.data.id);
        if (existing.empty()) {
          cy.add(def);
          added.add(def.data.id);
        } else {
          existing.data(def.data);
          existing.classes(def.classes);
        }
      }
    });
    applyPositions(tree, added);
  };

  // The first drag freezes the whole current layout so a reload looks the same.
  const dragged = new Set<string>();
  cy.on('dragfree', 'node.person', (event) => {
    dragged.add((event.target as NodeSingular).id());
    if (dragged.size > 1) return;
    queueMicrotask(() => {
      const tree = store.tree;
      const complete = personIds().every((id) => tree.positions?.[id] !== undefined);
      const nodes = complete ? persons().filter((n) => dragged.has(n.id())) : persons();
      const updates: Record<string, Position> = {};
      nodes.forEach((n) => {
        updates[n.id()] = { ...n.position() };
      });
      dragged.clear();
      store.apply((t) => setPositions(t, updates));
    });
  });

  let selectedId: string | null = null;
  let highlightOpts: FamilySideOptions = {};
  const applySelection = () => {
    const tree = store.tree;
    const lit = selectedId && getIndex(tree).persons.has(selectedId) ? computeHighlight(tree, selectedId, highlightOpts).elements : null;
    cy.batch(() => {
      cy.elements('.selected').removeClass('selected');
      if (!lit) {
        cy.elements('.dimmed').removeClass('dimmed');
        return;
      }
      cy.getElementById(selectedId!).addClass('selected');
      cy.elements().forEach((el) => {
        if (lit.has(el.id())) el.removeClass('dimmed');
        else el.addClass('dimmed');
      });
    });
  };

  const withoutHighlight = async <T>(run: () => Promise<T>): Promise<T> => {
    // Without this the export catches the selection ring mid-fade (transitions run on animation frames).
    const restore = transitions;
    setTransitions(false);
    cy.batch(() => cy.elements().removeClass('dimmed selected'));
    try {
      return await run();
    } finally {
      applySelection();
      if (restore) setTransitions(true);
    }
  };

  cy.on('tap', (event) => {
    if (event.target === cy) options.onTap?.(null);
    else if ((event.target as NodeSingular).hasClass?.('person')) options.onTap?.((event.target as NodeSingular).id());
  });

  const unsubscribe = store.subscribe((tree, change) => {
    if (change.kind === 'replace') fullRender(tree);
    else if (change.kind === 'apply' || change.kind === 'history') incrementalRender(tree);
    applySelection();
  });

  const resizeObserver =
    options.container && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          // Keep the visible center when the canvas resizes.
          const before = { w: cy.width(), h: cy.height() };
          cy.resize();
          const dx = (cy.width() - before.w) / 2;
          const dy = (cy.height() - before.h) / 2;
          if (before.w > 0 && before.h > 0 && (dx || dy)) cy.panBy({ x: dx, y: dy });
        })
      : undefined;
  if (options.container) resizeObserver?.observe(options.container);

  fullRender(store.tree);

  return {
    cy,
    fit,
    tidy: ({ animate } = {}) => runDagre(animate ?? persons().length <= ANIMATE_LIMIT),
    zoomBy: (factor) => {
      const level = Math.min(cy.maxZoom(), Math.max(cy.minZoom(), cy.zoom() * factor));
      cy.stop();
      cy.animate({ zoom: { level, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } } }, { duration: 150 });
    },
    select: (id, opts = {}) => {
      selectedId = id;
      highlightOpts = opts;
      applySelection();
    },
    center: (id) => {
      const node = cy.getElementById(id);
      if (node.empty()) return;
      cy.stop();
      cy.animate({ center: { eles: node } }, { duration: 300 });
    },
    reveal: (ids) => {
      const wanted = new Set(ids);
      const nodes = persons().filter((n) => wanted.has(n.id()));
      if (nodes.empty() || !options.container) return;
      const box = nodes.renderedBoundingBox();
      const offscreen = box.x1 < 0 || box.y1 < 0 || box.x2 > cy.width() || box.y2 > cy.height();
      if (!offscreen) return;
      cy.stop();
      cy.animate({ center: { eles: nodes } }, { duration: 300 });
    },
    exportPng: () =>
      withoutHighlight(async () => {
        const blob = await cy.png({ output: 'blob-promise', full: true, scale: 2, bg: theme.background });
        return new Uint8Array(await blob.arrayBuffer());
      }),
    exportSvg: async () => {
      await loadSvgExtension();
      return withoutHighlight(async () => cy.svg({ full: true, scale: 1, bg: theme.background }));
    },
    destroy: () => {
      resizeObserver?.disconnect();
      unsubscribe();
      cy.destroy();
    },
  };
}
