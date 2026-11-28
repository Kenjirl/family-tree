import JSZip from 'jszip';
import type { FamilyTree } from '../model/types';
import { CSV_NAMES, detectTableKind, type TableKind } from './columns';
import type { SourceTable, SourceTables } from './normalize';
import { treeToTables, type OutCell } from './tables';

const BOM = '\uFEFF';

function quote(cell: OutCell): string {
  const value = String(cell);
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: OutCell[][]): string {
  return BOM + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

export function detectDelimiter(content: string): ',' | ';' {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (const ch of content) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch === ',') commas++;
    else if (!inQuotes && ch === ';') semicolons++;
  }
  return semicolons > commas ? ';' : ',';
}

export function parseCsv(content: string): string[][] {
  const textValue = content.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(textValue);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < textValue.length; i++) {
    const ch = textValue[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (textValue[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && textValue[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function exportCsvZip(tree: FamilyTree): Promise<Uint8Array> {
  const zip = new JSZip();
  const tables = treeToTables(tree);
  for (const [kind, rows] of Object.entries(tables) as [TableKind, OutCell[][]][]) {
    zip.file(CSV_NAMES[kind], toCsv(rows));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export interface TextFile {
  name: string;
  content: string;
}

export function csvTableKind(file: TextFile, rows: string[][]): TableKind | null {
  const base = (file.name.split('/').pop() ?? file.name).toLowerCase().replace(/\.csv$/, '');
  for (const [kind, name] of Object.entries(CSV_NAMES) as [TableKind, string][]) {
    if (base === name.replace(/\.csv$/, '')) return kind;
  }
  const header = rows.find((r) => r.some((c) => c.trim() !== ''));
  return header ? detectTableKind(header) : null;
}

export function readCsvFiles(files: TextFile[]): { tables: SourceTables; unknown: string[] } {
  const tables: SourceTables = {};
  const unknown: string[] = [];
  for (const file of files) {
    const rows = parseCsv(file.content);
    const kind = csvTableKind(file, rows);
    if (!kind || tables[kind]) {
      unknown.push(file.name);
      continue;
    }
    const table: SourceTable = { source: file.name.split('/').pop() ?? file.name, rows, firstRow: 1 };
    tables[kind] = table;
  }
  return { tables, unknown };
}
