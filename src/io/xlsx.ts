import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { FamilyTree } from '../model/types';
import { detectTableKind, normalizeHeader, SHEET_NAMES, type TableKind } from './columns';
import type { Cell, SourceTables } from './normalize';
import { treeToTables, type OutCell } from './tables';

const WIDTHS: Record<TableKind, number[]> = {
  persons: [14, 28, 16, 14, 14, 14, 40],
  relations: [14, 12, 14, 14, 14],
  meta: [16, 32],
  positions: [14, 10, 10],
};

const FROZEN_HEADER =
  '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView>';

// SheetJS CE cannot write frozen panes; patch the sheet XML instead.
async function freezeHeaderRows(data: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(data);
  const sheets = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name));
  for (const name of sheets) {
    const xml = await zip.file(name)!.async('string');
    zip.file(name, xml.replace(/<sheetView workbookViewId="0"\s*\/>/, FROZEN_HEADER));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function exportXlsx(tree: FamilyTree): Promise<Uint8Array> {
  const workbook = XLSX.utils.book_new();
  const tables = treeToTables(tree);
  for (const kind of ['persons', 'relations', 'meta', 'positions'] as const) {
    const rows = tables[kind];
    if (!rows) continue;
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = WIDTHS[kind].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, sheet, SHEET_NAMES[kind]);
  }
  const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
  return freezeHeaderRows(new Uint8Array(out));
}

const SHEET_ALIASES: Record<string, TableKind> = {
  orang: 'persons',
  persons: 'persons',
  people: 'persons',
  relasi: 'relations',
  relations: 'relations',
  meta: 'meta',
  posisi: 'positions',
  positions: 'positions',
};

export function readXlsx(data: Uint8Array): { tables: SourceTables; unknown: string[] } {
  const workbook = XLSX.read(data, { type: 'array', cellDates: true });
  const tables: SourceTables = {};
  const unknown: string[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet?.['!ref']) continue;
    const rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, { header: 1, raw: true, defval: '', blankrows: true });
    const header = rows.find((r) => r.some((c) => String(c ?? '').trim() !== ''));
    const kind =
      SHEET_ALIASES[normalizeHeader(name)] ?? (header ? detectTableKind(header.map((c) => String(c ?? ''))) : null);
    if (!kind || tables[kind]) {
      unknown.push(name);
      continue;
    }
    const range = XLSX.utils.decode_range(sheet['!ref']);
    tables[kind] = { source: name, rows, firstRow: range.s.r + 1 };
  }
  return { tables, unknown };
}

export function workbookFromSheets(sheets: Record<string, (OutCell | Date | null)[][]>): Uint8Array {
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), name);
  }
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

