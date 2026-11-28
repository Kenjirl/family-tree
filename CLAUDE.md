# Silsilah — Pembuat Pohon Keluarga di Browser

Aplikasi web statis (tanpa server/database) untuk membuat pohon keluarga sebagai graf interaktif, dengan autosave di browser, peringatan sebelum keluar, serta ekspor/impor XLSX, CSV-ZIP, JSON, PNG, dan SVG.

**Spesifikasi lengkap: `docs/SPEC.md`. Baca bagian yang relevan sebelum mengubah fitur apa pun.** Jika permintaan bertentangan dengan spesifikasi, tanyakan dulu, lalu perbarui `docs/SPEC.md` bersama kodenya.

## Stack

TypeScript · Vite · Tailwind CSS v4 (`@tailwindcss/vite`) · Cytoscape.js + cytoscape-dagre + cytoscape-svg · SheetJS (xlsx, dari CDN resmi SheetJS) · JSZip · Vitest. UI tanpa framework (DOM API + helper kecil di `src/ui/dom.ts`).

## Perintah

```bash
npm run dev        # dev server
npm run build      # output statis ke dist/
npm run preview    # pratinjau hasil build
npm test           # vitest run
npm run typecheck  # tsc --noEmit
npm run check      # typecheck + test, keluaran ringkas
```

Sebelum menyatakan tugas selesai: `npm run typecheck` dan `npm test` harus lolos.

## Struktur

- `src/model/` — tipe, store, operasi murni (`ops.ts`), validasi
- `src/graph/` — indeks relasi, query turunan, konversi ke Cytoscape, render/layout/highlight
- `src/io/` — impor/ekspor tiap format, normalisasi, migrasi versi
- `src/persist/` — autosave localStorage, peringatan `beforeunload`
- `src/ui/` — toolbar, sidebar, panel, modal, toast, tema
- `tests/` — Vitest; `tests/fixtures/` untuk file impor contoh

## Aturan yang tidak boleh dilanggar

1. **Hanya `parent`, `spouse`, `sibling` yang disimpan.** Kakek, paman, sepupu, ipar, dan sebagainya selalu dihitung lewat `src/graph/queries.ts`, tidak pernah disimpan.
2. `sibling` manual hanya dipakai bila orang tua tidak tercatat. "Tambah saudara" pada orang yang sudah punya orang tua berarti menambah anak dari orang tua yang sama.
3. Larang siklus orang tua, relasi ke diri sendiri, relasi ganda, dan lebih dari 2 orang tua `biological`.
4. **Store adalah satu-satunya sumber kebenaran.** Semua perubahan lewat `ops` → `store.apply`. Cytoscape hanya tampilan; posisi drag ditulis balik lewat `ops.setPosition`.
5. Node union (pernikahan) hanya ada di lapisan tampilan dan tidak pernah diekspor.
6. `model/`, `graph/queries.ts`, `graph/toCytoscape.ts`, dan logika serialisasi `io/` harus murni (tanpa DOM) dan punya tes.
7. **Format file adalah kontrak.** Mengubah kolom, sheet, atau field JSON berarti menaikkan `formatVersion`, menambah langkah di `io/migrate.ts`, dan memperbarui tes round-trip. File lama harus tetap bisa diimpor.
8. Tanggal dan ID ditulis sebagai teks di XLSX/CSV. Tanggal boleh parsial (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`).
9. `dirtySinceExport` hanya direset oleh ekspor yang bisa diimpor ulang (XLSX, CSV-ZIP, JSON, PNG bersisip data) atau oleh impor.
10. Jangan memakai `alert`/`confirm`/`prompt`; gunakan modal sendiri. Teks `beforeunload` tidak bisa dikustomisasi, jadi jangan dicoba.
11. Tidak ada panggilan jaringan saat runtime dan tidak ada data pengguna yang dikirim ke mana pun.

## Konvensi

- Teks antarmuka (UI, pesan validasi, laporan impor, toast) **lewat kamus i18n**: `t('kunci', { param })` dari `src/i18n`; tambah kunci di `src/i18n/id.ts` dan `en.ts` (typecheck + `tests/i18n.test.ts` menjaga keduanya lengkap). Header kolom/nilai di XLSX/CSV tidak diterjemahkan. Bahasa dimuat sekali saat start (`src/i18n/init.ts`, diimpor pertama di `main.ts`); ganti bahasa = simpan pilihan lalu reload, pohon pulih dari autosave tanpa dialog. Kode, nama, dan komentar dalam bahasa Inggris.
- Styling dengan kelas Tailwind: netral `stone-*`, aksen `brand-*` (teal, di `src/styles.css`). Kelas tombol/input bersama ada di `cls` (`src/ui/forms.ts`); jangan menggabungkannya dengan kelas yang mengubah properti yang sama (mis. `inline-flex` + `hidden`). Warna untuk Cytoscape (dan warna inline lain) diambil dari `src/ui/theme.ts`; jangan hard-code warna di tempat lain.
- File kecil dan terfokus. Satu modal per file di `src/ui/modals/`.
- Pesan validasi untuk pengguna selalu menyebut lokasi (sheet/file + baris) dan cara memperbaikinya.

## Cara kerja hemat (untuk Claude)

- SPEC: cari bagian dulu (`grep -n '^##' docs/SPEC.md`), lalu baca rentang itu saja. Jangan baca file besar utuh bila hanya perlu satu fungsi.
- Ubah dengan `Edit` kecil; tulis ulang file utuh hanya untuk file baru atau perombakan total.
- Cek akhir cukup `npm run check` (typecheck + tes, keluaran ringkas).
- Cek di browser hanya untuk perubahan UI. Buka `http://localhost:5174/?contoh` (dev saja: memuat data contoh tanpa dialog) atau `?lanjut` (pulihkan autosave tanpa dialog), `?besar=3000` (pohon sintetis untuk uji performa). Utamakan `get_page_text`/`read_page`/`javascript_tool`; screenshot hanya untuk menilai tampilan, skala 0.5–0.6.
- Laporan akhir singkat: apa yang berubah, apa yang belum diverifikasi.

## Tahapan

Kerjakan sesuai urutan M1–M10 di `docs/SPEC.md` §12. Catat progres di bagian di bawah ini.

### Progres

- [x] M1 Scaffold
- [x] M2 Model & query
- [x] M3 Render graf
- [x] M4 Edit via UI
- [x] M5 Highlight
- [x] M6 Autosave & peringatan
- [x] M7 Ekspor/impor data
- [x] M8 Ekspor gambar
- [x] M9 Penyempurnaan — undo/redo, tampilan mobile, performa (diuji 3.000 orang), README, aksesibilitas modal (focus trap, Esc, fokus kembali, latar `inert`, modal bertumpuk)
- [x] M10 Pilihan bahasa Indonesia/English — switch ID/EN di toolbar (default EN), pilihan di `silsilah:ui`
