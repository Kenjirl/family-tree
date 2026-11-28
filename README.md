# Silsilah — Pembuat Pohon Keluarga di Browser

Aplikasi web statis untuk membuat, melihat, dan mengelola pohon keluarga sebagai graf interaktif. Semua proses berjalan di browser: **tanpa server, tanpa database, tanpa akun**, dan data tidak dikirim ke mana pun.

## Fitur

- Tambah orang dan relasi (orang tua, pasangan, saudara), termasuk beberapa anak sekaligus. Kerabat lain (kakek, paman, sepupu, ipar) dihitung otomatis.
- Graf tersusun per generasi: pasangan berdampingan, anak turun dari tengah pasangan. Node bisa digeser, dan tombol **Rapikan** menyusun ulang tata letak.
- Klik seseorang untuk menyorot seluruh keluarga dari pihaknya.
- Undo/redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`).
- Simpan otomatis di browser, dan peringatan sebelum menutup halaman bila ada perubahan yang belum diekspor.
- Ekspor dan impor ulang: **Excel (.xlsx)**, **CSV dalam ZIP**, **JSON**, dan **PNG** yang menyimpan data di dalam gambarnya. Ekspor gambar saja: PNG dan SVG.
- File Excel/CSV boleh diedit manual lalu diimpor lagi. Laporan impor menyebut sheet dan nomor baris setiap masalah.
- Tampilan desktop dan HP. Tetap lancar untuk ribuan orang (diuji 3.000 orang).

## Menjalankan

Butuh Node.js 20.19+ atau 22.12+.

```bash
npm install
npm run dev
```

Buka alamat yang ditampilkan (biasanya `http://localhost:5173`).

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Typecheck lalu build statis ke `dist/` |
| `npm run preview` | Pratinjau hasil build |
| `npm test` | Tes (Vitest) |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm run check` | Typecheck + tes, keluaran ringkas |

Hanya di mode dev: `/?contoh` memuat data contoh, `/?lanjut` memulihkan simpanan otomatis tanpa dialog, `/?besar=3000` memuat pohon sintetis 3.000 orang untuk uji performa.

## Deploy

Hasil `npm run build` adalah file statis di `dist/` yang bisa di-host di mana saja. Tidak ada variabel rahasia.

### Netlify / Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`

### GitHub Pages

Situs GitHub Pages proyek berada di sub-path `/<nama-repo>/`, jadi set `BASE_PATH` saat build. Contoh workflow `.github/workflows/deploy.yml`:

```yaml
name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
        env:
          BASE_PATH: /${{ github.event.repository.name }}/
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```

Lalu di **Settings → Pages**, pilih *Source: GitHub Actions*.

## Data dan privasi

- Data tersimpan otomatis di `localStorage` browser yang Anda pakai. Ini hanya pengaman; **simpanan resmi adalah file yang Anda ekspor**. Membersihkan data browser atau memakai browser lain berarti simpanan otomatis tidak ada.
- Aplikasi tidak melakukan panggilan jaringan saat dipakai, selain memuat file situsnya sendiri.

## Format file

Struktur sheet/kolom XLSX dan CSV, format JSON, serta aturan impor dijelaskan di [docs/SPEC.md](docs/SPEC.md) (§9–§10). Format diberi nomor versi (`format_version`). File dari versi lama tetap bisa diimpor.

## Teknologi

TypeScript, Vite, Tailwind CSS v4, Cytoscape.js (+ dagre, svg), SheetJS, JSZip, Vitest. Antarmuka tanpa framework. Struktur kode dan aturan pengembangan ada di [CLAUDE.md](CLAUDE.md) dan [docs/SPEC.md](docs/SPEC.md).
