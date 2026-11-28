import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../src/io/csv';
import { exportCsvZip } from '../src/io/csv';
import { importFiles, type ImportFile, type ImportReport } from '../src/io/import';
import { exportJson } from '../src/io/json';
import { migrate } from '../src/io/migrate';
import { exportXlsx, workbookFromSheets } from '../src/io/xlsx';
import { normalizeRelation } from '../src/model/rules';
import type { FamilyTree } from '../src/model/types';
import { sampleTree } from './helpers';

const options = { now: '2026-11-26T12:00:00Z', appVersion: 'test' };
const fixture = (name: string): ImportFile => ({
  name,
  data: new Uint8Array(readFileSync(join(__dirname, 'fixtures', name))),
});
const encode = (text: string) => new TextEncoder().encode(text);

function canonical(tree: FamilyTree) {
  return {
    ...tree,
    persons: [...tree.persons].sort((a, b) => a.id.localeCompare(b.id)),
    relations: tree.relations.map(normalizeRelation).sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function richTree(): FamilyTree {
  const tree = sampleTree();
  tree.persons.push(
    { id: '001', name: 'Ratna "Nana", S.Pd.', clan: 'Lehot', gender: 'P', birthDate: '1999-02-28', notes: 'Baris satu\nbaris dua; titik koma' },
    { id: 'p_angkat1', name: 'Élise Õmar', gender: 'X', birthDate: '2005-07', deathDate: '2006' },
  );
  tree.relations.push(
    { id: 'r_10', type: 'spouse', from: '001', to: 'p_paman01', status: 'divorced' },
    { id: 'r_11', type: 'parent', from: 'p_paman01', to: 'p_angkat1', kind: 'adopted' },
    { id: 'r_12', type: 'parent', from: '001', to: 'p_angkat1', kind: 'step' },
    { id: 'r_13', type: 'spouse', from: 'p_ayah001', to: 'p_ibu0001', status: 'widowed' },
  );
  tree.relations = tree.relations.filter((r) => r.id !== 'r_6');
  tree.positions = { p_kakek01: { x: 10.5, y: -20 }, '001': { x: 300, y: 412.25 } };
  return tree;
}

function expectOk(report: ImportReport): FamilyTree {
  expect(report.errors).toEqual([]);
  expect(report.tree).toBeDefined();
  return report.tree!;
}

describe('round-trip: import(export(tree)) equals tree', () => {
  for (const [label, make] of [
    ['sample', sampleTree],
    ['rich', richTree],
  ] as const) {
    it(`JSON (${label})`, async () => {
      const tree = make();
      const report = await importFiles([{ name: 'x.json', data: encode(exportJson(tree)) }], options);
      expect(canonical(expectOk(report))).toEqual(canonical(tree));
      expect(report.warnings).toEqual([]);
    });

    it(`XLSX (${label})`, async () => {
      const tree = make();
      const report = await importFiles([{ name: 'x.xlsx', data: await exportXlsx(tree) }], options);
      expect(canonical(expectOk(report))).toEqual(canonical(tree));
      expect(report.warnings).toEqual([]);
    });

    it(`CSV-ZIP (${label})`, async () => {
      const tree = make();
      const report = await importFiles([{ name: 'x.zip', data: await exportCsvZip(tree) }], options);
      expect(canonical(expectOk(report))).toEqual(canonical(tree));
      expect(report.warnings).toEqual([]);
    });
  }
});

describe('XLSX export details', () => {
  it('writes ids and dates as text, freezes the header row', async () => {
    const zip = await JSZip.loadAsync(await exportXlsx(richTree()));
    const sheet1 = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    expect(sheet1).toContain('state="frozen"');
    expect(sheet1).not.toMatch(/<c r="A\d+"[^>]*t="n"/);
    expect(sheet1).not.toMatch(/<c r="E\d+"[^>]*t="n"/);
  });
});

describe('CSV', () => {
  it('writes UTF-8 BOM and RFC 4180 quoting; parses it back', () => {
    const rows = [['a', 'b,c', 'say "hi"', 'x\ny', ' pad']];
    const csv = toCsv(rows);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"b,c","say ""hi""","x\ny"," pad"');
    expect(parseCsv(csv)).toEqual(rows);
  });

  it('detects ; as delimiter', () => {
    expect(parseCsv('a;b;"c;d"\r\n1;2;3')).toEqual([
      ['a', 'b', 'c;d'],
      ['1', '2', '3'],
    ]);
  });
});

describe('tolerant import (fixtures)', () => {
  it('hand-edited XLSX: aliases, numeric ids, Excel dates, blank rows, no Meta', async () => {
    const report = await importFiles([fixture('keluarga-manual.xlsx')], options);
    const tree = expectOk(report);
    expect(tree.meta.title).toBe('keluarga-manual');
    expect(tree.persons.map((p) => p.id)).toEqual(['1', '2', '3', '4', '5']);
    const byId = (id: string) => tree.persons.find((p) => p.id === id)!;
    expect(byId('1')).toEqual({ id: '1', name: 'Ahmad', gender: 'L', birthDate: '1940', deathDate: '2010' });
    expect(byId('2')).toMatchObject({ gender: 'P', birthDate: '1945-07-17', notes: 'Lahir di Solo, Jawa Tengah' });
    expect(byId('3').birthDate).toBe('1970-03');
    expect(byId('4').birthDate).toBeUndefined();
    expect(byId('4').notes).toBe('Tanggal lahir asli: 12/05/1972');
    expect(byId('5').gender).toBe('X');

    const rel = (type: string, from: string, to: string) =>
      tree.relations.find((r) => r.type === type && r.from === from && r.to === to);
    expect(rel('spouse', '1', '2')).toBeDefined();
    expect(rel('spouse', '3', '4')?.status).toBe('divorced');
    expect(rel('parent', '4', '5')?.kind).toBe('adopted');
    expect(rel('parent', '2', '3')?.kind).toBeUndefined();
    expect(tree.relations).toHaveLength(6);
    expect(tree.relations.every((r) => r.id.startsWith('r_'))).toBe(true);

    const codes = report.warnings.map((w) => w.code).sort();
    expect(codes).toEqual(['person-invalid-date', 'relation-duplicate', 'table-missing']);
    const dup = report.warnings.find((w) => w.code === 'relation-duplicate')!;
    expect(dup.location).toEqual({ source: 'RELASI', row: 9 });
    const date = report.warnings.find((w) => w.code === 'person-invalid-date')!;
    expect(date.location).toEqual({ source: 'orang', row: 8 });
  });

  it('loose CSV files with ; delimiter, BOM, capital headers and leading-zero ids', async () => {
    const report = await importFiles([fixture('orang.csv'), fixture('relasi.csv')], options);
    const tree = expectOk(report);
    expect(tree.persons.map((p) => p.id)).toEqual(['001', '002', '003']);
    expect(tree.persons[0]!.notes).toBe('Kepala keluarga; pensiunan');
    expect(tree.persons[2]!.notes).toBe('Catatan dengan "kutip"');
    expect(tree.relations).toHaveLength(3);
  });

  it('recognizes CSV files by header when names differ', async () => {
    const files: ImportFile[] = [
      { name: 'data1.csv', data: encode('id,nama\na,Ani\nb,Bayu\n') },
      { name: 'data2.csv', data: encode('jenis,dari,ke\npasangan,a,b\n') },
    ];
    expect(expectOk(await importFiles(files, options)).relations).toHaveLength(1);
  });
});

describe('import errors are reported with location and fix', () => {
  it('unknown ids, cycles and missing names abort the import', async () => {
    const data = workbookFromSheets({
      Orang: [
        ['id', 'nama'],
        ['a', 'Ani'],
        ['b', ''],
        ['c', 'Cici'],
      ],
      Relasi: [
        ['jenis', 'dari', 'ke'],
        ['orang_tua', 'a', 'c'],
        ['orang_tua', 'c', 'a'],
        ['pasangan', 'a', 'zz'],
        ['tetangga', 'a', 'c'],
      ],
    });
    const report = await importFiles([{ name: 'rusak.xlsx', data }], options);
    expect(report.tree).toBeUndefined();
    const codes = report.errors.map((e) => e.code).sort();
    expect(codes).toEqual(['parent-cycle', 'person-missing-name', 'relation-missing-person', 'relation-unknown-type']);
    const missing = report.errors.find((e) => e.code === 'relation-missing-person')!;
    expect(missing.location).toEqual({ source: 'Relasi', row: 4 });
    expect(missing.message).toMatch(/"zz"/);
    expect(report.errors.find((e) => e.code === 'parent-cycle')!.message).toMatch(/Ani → Cici → Ani/);
  });

  it('rejects files from a newer version and unknown formats', async () => {
    const newer = { ...sampleTree(), formatVersion: 3 };
    const r1 = await importFiles([{ name: 'baru.json', data: encode(JSON.stringify(newer)) }], options);
    expect(r1.errors[0]?.code).toBe('format-newer');

    const r2 = await importFiles([{ name: 'foto.gif', data: new Uint8Array([0x47, 0x49, 0x46]) }], options);
    expect(r2.errors[0]?.code).toBe('file-unsupported');

    const r3 = await importFiles([{ name: 'x.json', data: encode('{"broken"') }], options);
    expect(r3.errors[0]?.code).toBe('file-unreadable');

    const meta = workbookFromSheets({ Orang: [['id', 'nama'], ['a', 'A']], Meta: [['kunci', 'nilai'], ['format_version', '9']] });
    const r4 = await importFiles([{ name: 'x.xlsx', data: meta }], options);
    expect(r4.errors[0]?.code).toBe('format-newer');
  });

  it('missing Orang sheet or required column is an error', async () => {
    const noPersons = workbookFromSheets({ Relasi: [['jenis', 'dari', 'ke']] });
    expect((await importFiles([{ name: 'x.xlsx', data: noPersons }], options)).errors[0]?.code).toBe('table-missing');
    const noName = workbookFromSheets({ Orang: [['id', 'nama_lengkap'], ['a', 'Ani']] });
    const report = await importFiles([{ name: 'x.xlsx', data: noName }], options);
    expect(report.errors[0]).toMatchObject({ code: 'column-missing', location: { source: 'Orang', row: 1 } });
  });
});

describe('format v1 files (before marga)', () => {
  it('JSON v1 imports and becomes v2', async () => {
    const v1 = { ...sampleTree(), formatVersion: 1, persons: sampleTree().persons.map(({ clan: _c, ...p }) => p) };
    const report = await importFiles([{ name: 'lama.json', data: encode(JSON.stringify(v1)) }], options);
    expect(report.errors).toEqual([]);
    expect(report.tree!.formatVersion).toBe(2);
    expect(report.tree!.persons.every((p) => p.clan === undefined)).toBe(true);
  });

  it('XLSX v1 without a marga column imports', async () => {
    const data = workbookFromSheets({
      Orang: [['id', 'nama', 'jenis_kelamin'], ['a', 'Ani', 'P']],
      Relasi: [['id', 'jenis', 'dari', 'ke', 'keterangan']],
      Meta: [['kunci', 'nilai'], ['format', 'silsilah'], ['format_version', '1']],
    });
    const report = await importFiles([{ name: 'lama.xlsx', data }], options);
    expect(report.errors).toEqual([]);
    expect(report.tree!.persons).toEqual([{ id: 'a', name: 'Ani', gender: 'P' }]);
  });

  it('reads the marga column and its aliases', async () => {
    const data = workbookFromSheets({ Orang: [['ID', 'Name', 'Surname'], ['a', 'Kenji Lehot', ' Lehot ']] });
    const report = await importFiles([{ name: 'x.xlsx', data }], options);
    expect(report.tree!.persons[0]).toMatchObject({ name: 'Kenji Lehot', clan: 'Lehot' });
  });
});

describe('migrate', () => {
  it('passes v1 through and rejects non-silsilah data', () => {
    const tree = sampleTree();
    expect(migrate(tree)).toEqual(tree);
    expect(migrate({ ...tree, formatVersion: 1 }).formatVersion).toBe(2);
    expect(() => migrate({ format: 'gedcom' })).toThrow(/tidak dikenali/);
  });
});
