import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const here = dirname(fileURLToPath(import.meta.url));

const orang = [
  ['Daftar keluarga (diketik manual)'],
  [],
  ['ID', ' Name ', 'Gender', 'Tanggal Lahir', 'tanggal_wafat', 'Catatan', 'Kolom Tambahan'],
  [1, 'Ahmad', 'l', 1940, 2010, '', 'abaikan'],
  [2, 'Siti', 'Perempuan', new Date(1945, 6, 17), '', 'Lahir di Solo, Jawa Tengah', ''],
  [],
  [3, 'Budi', 'L', '1970-03', '', '', ''],
  [4, 'Rina', 'p', '12/05/1972', '', '', ''],
  [5, 'Andi', '?', 2000, '', '', ''],
];

const relasi = [
  ['Type', 'From', 'To', 'Keterangan'],
  ['pasangan', 1, 2, 'Menikah'],
  ['Orang Tua', 1, 3, ''],
  ['orang_tua', 2, 3, 'kandung'],
  ['PASANGAN', 3, 4, 'cerai'],
  ['orang_tua', 3, 5, ''],
  ['orang_tua', 4, 5, 'angkat'],
  [],
  ['pasangan', 2, 1, ''],
];

const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(orang, { cellDates: true }), 'orang');
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(relasi), 'RELASI');
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['catatan bebas']]), 'Lain-lain');
writeFileSync(join(here, 'keluarga-manual.xlsx'), XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
console.log('wrote keluarga-manual.xlsx');
