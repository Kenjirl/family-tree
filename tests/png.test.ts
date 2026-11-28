import { describe, expect, it } from 'vitest';
import { importFiles } from '../src/io/import';
import { exportJson } from '../src/io/json';
import { crc32, embedText, extractText, isPng } from '../src/io/png';
import { normalizeRelation } from '../src/model/rules';
import type { FamilyTree } from '../src/model/types';
import { sampleTree } from './helpers';

const TINY_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);
const options = { now: '2026-11-26T12:00:00Z', appVersion: 'test' };

function chunkTypes(png: Uint8Array): string[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const types: string[] = [];
  let offset = 8;
  while (offset < png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    const crc = view.getUint32(offset + 8 + length);
    expect(crc32(png.subarray(offset + 4, offset + 8 + length))).toBe(crc);
    types.push(type);
    offset += 12 + length;
  }
  return types;
}

const canonical = (tree: FamilyTree) => ({
  ...tree,
  persons: [...tree.persons].sort((a, b) => a.id.localeCompare(b.id)),
  relations: tree.relations.map(normalizeRelation).sort((a, b) => a.id.localeCompare(b.id)),
});

describe('PNG iTXt embedding (§9.4)', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('inserts an iTXt chunk before IEND with valid CRCs, and reads it back', () => {
    const text = '{"judul":"Keluarga Élise — 李"}';
    const out = embedText(TINY_PNG, text);
    expect(isPng(out)).toBe(true);
    expect(chunkTypes(out)).toEqual(['IHDR', 'IDAT', 'iTXt', 'IEND']);
    expect(extractText(out)).toBe(text);
    expect(extractText(TINY_PNG)).toBeNull();
  });

  it('replaces an existing chunk instead of adding a second one', () => {
    const twice = embedText(embedText(TINY_PNG, 'lama'), 'baru');
    expect(chunkTypes(twice).filter((t) => t === 'iTXt')).toHaveLength(1);
    expect(extractText(twice)).toBe('baru');
  });

  it('ignores a corrupted chunk', () => {
    const out = embedText(TINY_PNG, 'data');
    const broken = out.slice();
    broken[broken.length - 20]! ^= 0xff;
    expect(extractText(broken)).toBeNull();
  });
});

describe('PNG import', () => {
  it('round-trip: import(PNG with embedded data) equals tree', async () => {
    const tree = sampleTree();
    tree.positions = { p_kakek01: { x: 1, y: 2 } };
    const png = embedText(TINY_PNG, exportJson(tree));
    const report = await importFiles([{ name: 'pohon.png', data: png }], options);
    expect(report.errors).toEqual([]);
    expect(report.format).toBe('png');
    expect(canonical(report.tree!)).toEqual(canonical(tree));
  });

  it('an image-only PNG is rejected with an explanation', async () => {
    const report = await importFiles([{ name: 'gambar.png', data: TINY_PNG }], options);
    expect(report.tree).toBeUndefined();
    expect(report.errors[0]?.message).toMatch(/tidak berisi data pohon/);
  });
});
