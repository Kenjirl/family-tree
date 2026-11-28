import JSZip from 'jszip';
import type { FamilyTree } from '../model/types';
import { validateTree, type Issue } from '../model/validate';
import { readCsvFiles, type TextFile } from './csv';
import { parseJsonTree } from './json';
import { extractText, isPng } from './png';
import { cleanImportedTree, normalizeTables, type NormalizeContext, type NormalizeResult, type SourceTables } from './normalize';
import { readXlsx } from './xlsx';

export interface ImportFile {
  name: string;
  data: Uint8Array;
}

export type ImportFormat = 'json' | 'xlsx' | 'csv' | 'png';

export interface ImportReport {
  format: ImportFormat | null;
  sourceName: string;
  tree?: FamilyTree;
  errors: Issue[];
  warnings: Issue[];
  stats: { persons: number; relations: number };
}

export interface ImportOptions {
  now: string;
  appVersion: string;
}

const extension = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
const baseName = (name: string) => (name.split('/').pop() ?? name).replace(/\.[^.]+$/, '');
const decode = (data: Uint8Array) => new TextDecoder('utf-8').decode(data);

export function detectFormat(files: ImportFile[]): ImportFormat | null {
  if (files.length === 0) return null;
  const exts = files.map((f) => extension(f.name));
  if (files.length > 1) return exts.every((e) => e === 'csv') ? 'csv' : null;
  const [file] = files;
  const ext = exts[0];
  const bytes = file!.data;
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (ext === 'json') return 'json';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext === 'csv') return 'csv';
  if (ext === 'png' || isPng(bytes)) return 'png';
  if (ext === 'zip') return 'csv';
  if (isZip) return 'xlsx';
  if (bytes[0] === 0x7b) return 'json';
  return null;
}

function report(format: ImportFormat | null, sourceName: string, result: NormalizeResult): ImportReport {
  const errors = [...result.errors];
  const warnings = [...result.warnings];
  let tree: FamilyTree | undefined;
  if (errors.length === 0) {
    const validation = validateTree(result.tree, { locations: result.locations });
    errors.push(...validation.errors);
    warnings.push(...validation.warnings);
    if (errors.length === 0) tree = cleanImportedTree(result.tree);
  }
  return {
    format,
    sourceName,
    errors,
    warnings,
    ...(tree ? { tree } : {}),
    stats: { persons: (tree ?? result.tree).persons.length, relations: (tree ?? result.tree).relations.length },
  };
}

function failure(format: ImportFormat | null, sourceName: string, issue: Issue): ImportReport {
  return { format, sourceName, errors: [issue], warnings: [], stats: { persons: 0, relations: 0 } };
}

function unknownTablesWarning(names: string[], kind: 'sheet' | 'file'): Issue[] {
  return names.map((name) => ({
    code: 'table-missing' as const,
    location: { source: name },
    message:
      kind === 'sheet'
        ? `Sheet "${name}" tidak dikenali dan diabaikan. Nama sheet yang dipakai: Orang, Relasi, Meta, Posisi.`
        : `File "${name}" tidak dikenali dan diabaikan. Nama file yang dipakai: orang.csv, relasi.csv, meta.csv, posisi.csv.`,
  }));
}

function fromTables(
  format: ImportFormat,
  sourceName: string,
  tables: SourceTables,
  unknown: string[],
  kind: 'sheet' | 'file',
  ctx: NormalizeContext,
): ImportReport {
  const result = normalizeTables(tables, ctx);
  result.warnings.unshift(...unknownTablesWarning(unknown, kind));
  return report(format, sourceName, result);
}

export async function importFiles(files: ImportFile[], options: ImportOptions): Promise<ImportReport> {
  const format = detectFormat(files);
  const sourceName = files.length === 1 ? files[0]!.name : `${files.length} file`;
  const ctx: NormalizeContext = {
    fallbackTitle: files.length === 1 ? baseName(files[0]!.name) : 'Pohon impor',
    now: options.now,
    appVersion: options.appVersion,
  };

  if (!format) {
    return failure(null, sourceName, {
      code: 'file-unsupported',
      location: { source: sourceName },
      message:
        files.length > 1
          ? 'Beberapa file hanya bisa diimpor bila semuanya CSV (orang.csv, relasi.csv, …). Pilih satu file untuk format lain.'
          : 'Format file tidak didukung. Gunakan file .xlsx, .zip (CSV), .csv, .json, atau .png (bisa diimpor ulang) hasil ekspor Silsilah.',
    });
  }

  try {
    switch (format) {
      case 'json':
        return report('json', sourceName, parseJsonTree(decode(files[0]!.data), files[0]!.name));

      case 'xlsx': {
        const { tables, unknown } = readXlsx(files[0]!.data);
        return fromTables('xlsx', sourceName, tables, unknown, 'sheet', ctx);
      }

      case 'csv': {
        let textFiles: TextFile[];
        const first = files[0]!;
        if (files.length === 1 && extension(first.name) === 'zip') {
          const zip = await JSZip.loadAsync(first.data);
          if (zip.file('[Content_Types].xml')) {
            const { tables, unknown } = readXlsx(first.data);
            return fromTables('xlsx', sourceName, tables, unknown, 'sheet', ctx);
          }
          const entries = Object.values(zip.files).filter((f) => !f.dir && extension(f.name) === 'csv' && !f.name.startsWith('__MACOSX/'));
          textFiles = await Promise.all(entries.map(async (f) => ({ name: f.name, content: await f.async('string') })));
          if (textFiles.length === 0) {
            return failure('csv', sourceName, {
              code: 'table-missing',
              location: { source: sourceName },
              message: 'File ZIP tidak berisi file CSV. Gunakan ZIP hasil ekspor Silsilah (orang.csv, relasi.csv, …).',
            });
          }
        } else {
          textFiles = files.map((f) => ({ name: f.name, content: decode(f.data) }));
        }
        const { tables, unknown } = readCsvFiles(textFiles);
        return fromTables('csv', sourceName, tables, unknown, 'file', ctx);
      }

      case 'png': {
        const embedded = extractText(files[0]!.data);
        if (embedded === null) {
          return failure('png', sourceName, {
            code: 'file-unsupported',
            location: { source: sourceName },
            message:
              'Gambar PNG ini tidak berisi data pohon. Hanya PNG yang diekspor dengan pilihan "PNG (bisa diimpor ulang)" yang dapat diimpor; gunakan file tersebut atau file .xlsx/.json.',
          });
        }
        return report('png', sourceName, parseJsonTree(embedded, files[0]!.name));
      }
    }
  } catch (error) {
    console.error(error);
    return failure(format, sourceName, {
      code: 'file-unreadable',
      location: { source: sourceName },
      message: 'File tidak dapat dibaca; mungkin rusak atau bukan file yang diharapkan. Coba ekspor ulang file tersebut.',
    });
  }
}
