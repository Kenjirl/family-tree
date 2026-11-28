import { downloadFile } from '../io/download';
import { exportFileName } from '../io/filename';
import type { ImportFile } from '../io/import';
import { exportJson } from '../io/json';
import type { AppContext } from './context';
import { importReportDialog } from './modals/importReport';
import { unsavedDialog } from './modals/unsaved';
import { toast } from './toast';

export type DataFormat = 'xlsx' | 'csv' | 'json';
export type ImageFormat = 'png-data' | 'png' | 'svg';
export type ExportFormat = DataFormat | ImageFormat;

export const DATA_FORMAT_LABELS: Record<DataFormat, string> = {
  xlsx: 'Excel (.xlsx)',
  csv: 'CSV dalam ZIP (.zip)',
  json: 'JSON (.json)',
};

export const IMAGE_FORMAT_LABELS: Record<ImageFormat, string> = {
  'png-data': 'PNG (bisa diimpor ulang)',
  png: 'PNG gambar saja',
  svg: 'SVG (gambar vektor)',
};

export function isReimportable(format: ExportFormat): boolean {
  return format !== 'png' && format !== 'svg';
}

export async function exportData(ctx: AppContext, format: ExportFormat): Promise<boolean> {
  const tree = ctx.store.tree;
  try {
    let fileName: string;
    switch (format) {
      case 'xlsx': {
        const { exportXlsx } = await import('../io/xlsx');
        fileName = exportFileName(tree.meta.title, new Date(), 'xlsx');
        downloadFile(await exportXlsx(tree), fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        break;
      }
      case 'csv': {
        const { exportCsvZip } = await import('../io/csv');
        fileName = exportFileName(tree.meta.title, new Date(), 'zip');
        downloadFile(await exportCsvZip(tree), fileName, 'application/zip');
        break;
      }
      case 'json':
        fileName = exportFileName(tree.meta.title, new Date(), 'json');
        downloadFile(exportJson(tree), fileName, 'application/json');
        break;
      case 'png-data':
      case 'png': {
        if (!ctx.view) throw new Error('Graph view not mounted');
        let png = await ctx.view.exportPng();
        if (format === 'png-data') {
          const { embedText } = await import('../io/png');
          png = embedText(png, exportJson(tree));
        }
        fileName = exportFileName(tree.meta.title, new Date(), 'png');
        downloadFile(png, fileName, 'image/png');
        break;
      }
      case 'svg': {
        if (!ctx.view) throw new Error('Graph view not mounted');
        fileName = exportFileName(tree.meta.title, new Date(), 'svg');
        downloadFile(await ctx.view.exportSvg(), fileName, 'image/svg+xml');
        break;
      }
    }
    // Only if nothing changed while the file was being built.
    if (isReimportable(format) && ctx.store.tree === tree) ctx.store.markExported();
    toast(
      isReimportable(format)
        ? `Diekspor sebagai ${fileName}`
        : `Diekspor sebagai ${fileName} (hanya gambar; ekspor data agar bisa diimpor ulang)`,
      'info',
      isReimportable(format) ? 2500 : 4500,
    );
    return true;
  } catch (error) {
    console.error(error);
    toast('Ekspor gagal. Coba lagi atau pilih format lain.', 'error', 4000);
    return false;
  }
}

export async function confirmReplace(ctx: AppContext, action: string): Promise<boolean> {
  if (!ctx.store.dirtySinceExport) return true;
  const choice = await unsavedDialog({ action, canExport: true });
  if (choice === 'cancel') return false;
  if (choice === 'export') return exportData(ctx, 'xlsx');
  return true;
}

async function readFiles(files: File[]): Promise<ImportFile[]> {
  return Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })));
}

export async function importFromFiles(ctx: AppContext, files: File[], askBeforeReplace = true): Promise<void> {
  if (files.length === 0) return;
  const { importFiles } = await import('../io/import');
  const report = await importFiles(await readFiles(files), {
    now: new Date().toISOString(),
    appVersion: __APP_VERSION__,
  });
  const ok = await importReportDialog(report);
  if (!ok || !report.tree) return;
  if (askBeforeReplace && !(await confirmReplace(ctx, 'mengimpor file ini'))) return;
  ctx.selection.set(null);
  ctx.store.replace(report.tree, { dirty: false });
  toast(`Diimpor: ${report.stats.persons} orang, ${report.stats.relations} relasi.`);
}

const ACCEPT = '.xlsx,.xls,.zip,.csv,.json,.png';

export async function pickAndImport(ctx: AppContext): Promise<void> {
  if (!(await confirmReplace(ctx, 'mengimpor file'))) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = ACCEPT;
  input.multiple = true;
  input.addEventListener('change', () => void importFromFiles(ctx, [...(input.files ?? [])], false));
  input.click();
}
