import { describe, expect, it } from 'vitest';
import { buildBigTree } from '../src/dev/bigTree';
import { computeHighlight } from '../src/graph/highlight';
import { toCytoscape } from '../src/graph/toCytoscape';
import { exportCsvZip } from '../src/io/csv';
import { importFiles } from '../src/io/import';
import { exportJson } from '../src/io/json';
import { exportXlsx } from '../src/io/xlsx';
import { addPerson } from '../src/model/ops';
import { relativeCandidates } from '../src/model/relatives';
import { createStore } from '../src/model/store';
import { validateTree } from '../src/model/validate';

const N = 3000;
const tree = buildBigTree(N);
const options = { now: '2026-01-01T00:00:00Z', appVersion: 'test' };

async function within<T>(budgetMs: number, fn: () => T | Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await fn();
  expect(performance.now() - start).toBeLessThan(budgetMs);
  return result;
}

describe(`large tree (${N} persons)`, () => {
  it('builds the expected size', () => {
    expect(tree.persons).toHaveLength(N);
  });

  it('validates, maps to graph elements and highlights quickly', async () => {
    await within(300, () => validateTree(tree));
    await within(200, () => toCytoscape(tree));
    await within(300, () => {
      for (let i = 0; i < 10; i++) computeHighlight(tree, tree.persons[i * 250]!.id);
    });
  });

  it('checks every candidate in the relation modal quickly (no O(n²))', async () => {
    const someone = tree.persons[1000]!.id;
    for (const role of ['child', 'parent', 'spouse', 'sibling'] as const) {
      await within(300, () => relativeCandidates(tree, someone, role));
    }
  });

  it('edits and undoes quickly', async () => {
    const store = createStore(tree);
    await within(200, () => store.apply((t) => addPerson(t, { id: 'z', name: 'Z', gender: 'X' })));
    await within(50, () => store.undo());
  });

  it('exports and re-imports every data format quickly', async () => {
    const json = await within(500, () => exportJson(tree));
    const xlsx = await within(1500, () => exportXlsx(tree));
    const zip = await within(1000, () => exportCsvZip(tree));
    for (const [name, data] of [
      ['x.json', new TextEncoder().encode(json)],
      ['x.xlsx', xlsx],
      ['x.zip', zip],
    ] as const) {
      const report = await within(1500, () => importFiles([{ name, data }], options));
      expect(report.errors).toEqual([]);
      expect(report.stats.persons).toBe(N);
    }
  });
});
