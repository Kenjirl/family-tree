# Spesifikasi Proyek: Silsilah — Pembuat Pohon Keluarga di Browser

Versi spesifikasi: 1.0
Format data: `silsilah` v2 (v1 tetap bisa diimpor)

---

## 1. Ringkasan

Silsilah adalah aplikasi web statis untuk membuat, melihat, dan mengelola pohon keluarga dalam bentuk graf interaktif. Semua proses berjalan di browser pengguna:

- **Tidak ada server atau database.** Situs di-build menjadi file statis dan bisa di-host gratis (GitHub Pages, Netlify, Cloudflare Pages).
- **Data milik pengguna.** Data disimpan otomatis di browser (localStorage) sebagai pengaman, tetapi "penyimpanan resmi" adalah file yang diekspor pengguna.
- **Ekspor dan impor ulang.** Pohon dapat diekspor ke XLSX, CSV (ZIP), JSON, PNG, dan SVG. File XLSX, CSV-ZIP, JSON, dan PNG (dengan data tersisip) dapat diimpor kembali untuk langsung menampilkan graf.

### Tujuan utama

1. Pengguna dapat membuat orang (entitas) dan relasi (`pasangan`, `orang_tua`, `saudara`) dengan cepat.
2. Graf tersusun otomatis per generasi, dengan pasangan berdampingan dan anak turun dari tengah pasangan.
3. Klik seseorang → seluruh keluarga dari pihak orang tersebut ter-highlight, sisanya dipudarkan.
4. Pengguna diperingatkan sebelum meninggalkan halaman jika ada perubahan yang belum diekspor.
5. File hasil ekspor dapat dibuka/diedit di Excel dan diimpor kembali tanpa kehilangan data.

### Di luar cakupan v1

- Login, akun, sinkronisasi cloud, kolaborasi real-time.
- Penggabungan (merge) dua file pohon. Impor v1 selalu **mengganti** pohon yang sedang dibuka.
- Foto orang (bisa ditambahkan di versi berikutnya).
- Format GEDCOM (kandidat v2).

---

## 2. Tumpukan teknologi

| Kebutuhan | Pilihan | Alasan |
|---|---|---|
| Bahasa | **TypeScript** | Tipe data model mencegah banyak bug relasi; tetap JavaScript biasa saat build. |
| Build tool | **Vite** | Setup minimal, dev server cepat, output statis. |
| UI | **TypeScript tanpa framework** + **Tailwind CSS v4** | UI-nya terbatas (toolbar, sidebar, panel, modal); tanpa framework lebih sederhana dan ringan. |
| Graf | **Cytoscape.js** + **cytoscape-dagre** | Klik, highlight, zoom, drag, dan ekspor PNG bawaan; dagre menyusun generasi atas-ke-bawah. |
| Ekspor SVG | **cytoscape-svg** | Ekspor vektor untuk dicetak besar. |
| XLSX/CSV | **SheetJS (xlsx)** | Baca/tulis XLSX dan CSV. Instal dari CDN resmi SheetJS (versi npm registry sudah lama tidak diperbarui) — cek perintah instal terbaru di docs.sheetjs.com. |
| ZIP | **JSZip** | Membungkus beberapa CSV dalam satu file. |
| Tes | **Vitest** | Native untuk Vite; dipakai untuk model, query graf, dan round-trip impor/ekspor. |

Setup Tailwind v4 dengan Vite: paket `tailwindcss` + `@tailwindcss/vite`, tambahkan plugin di `vite.config.ts`, lalu `@import "tailwindcss";` di `src/styles.css`. Tidak perlu `tailwind.config.js` kecuali butuh kustomisasi tema (gunakan `@theme` di CSS).

---

## 3. Model data

### 3.1 Tipe (TypeScript)

```ts
// src/model/types.ts
export type Gender = 'L' | 'P' | 'X';            // Laki-laki, Perempuan, Tidak diketahui/lainnya

export interface Person {
  id: string;            // unik, stabil, tidak pernah berubah setelah dibuat
  name: string;          // wajib, tidak boleh kosong
  clan?: string;         // marga (opsional), ditampilkan sebagai badge, tidak digabung ke nama
  gender: Gender;        // default 'X'
  birthDate?: string;    // tanggal parsial: 'YYYY', 'YYYY-MM', atau 'YYYY-MM-DD'
  deathDate?: string;    // sama seperti birthDate
  notes?: string;
}

export type RelationType = 'parent' | 'spouse' | 'sibling';

export interface Relation {
  id: string;
  type: RelationType;
  from: string;          // parent: from = orang tua
  to: string;            // parent: to   = anak
  kind?: 'biological' | 'adopted' | 'step';      // hanya untuk 'parent', default 'biological'
  status?: 'married' | 'divorced' | 'widowed';   // hanya untuk 'spouse', default 'married'
}

export interface Position { x: number; y: number; }

export interface FamilyTree {
  format: 'silsilah';
  formatVersion: 2;
  meta: {
    title: string;
    createdAt: string;   // ISO 8601
    updatedAt: string;   // ISO 8601
    appVersion: string;
  };
  persons: Person[];
  relations: Relation[];
  positions?: Record<string, Position>;   // posisi node di kanvas, kunci = person.id
}
```

### 3.2 Aturan relasi (invarian)

1. **Hanya relasi dasar yang disimpan:** `parent`, `spouse`, dan `sibling` (manual). Hubungan lain (kakek, paman, sepupu, ipar, dll.) **selalu diturunkan** lewat query, tidak pernah disimpan.
2. `parent` berarah: `from` = orang tua, `to` = anak.
3. `spouse` dan `sibling` tidak berarah. Saat disimpan, urutkan sehingga `from < to` (perbandingan string) agar duplikat mudah dideteksi.
4. `sibling` **hanya** dipakai bila orang tua keduanya tidak tercatat. Jika keduanya punya minimal satu orang tua yang sama, mereka sudah otomatis saudara; relasi `sibling` manual menjadi redundan dan diberi peringatan.
5. Tidak boleh ada relasi ke diri sendiri.
6. Tidak boleh ada siklus `parent` (seseorang menjadi leluhur dirinya sendiri).
7. Maksimal **2 orang tua `biological`** per orang. Orang tua `adopted`/`step` tidak dibatasi.
8. Tidak boleh ada relasi ganda dengan `type`, `from`, `to` yang sama.
9. Menghapus orang juga menghapus semua relasinya dan posisinya.

Saat pengeditan lewat UI (`ops`), aturan 4 lebih ketat daripada saat impor: relasi `sibling` manual yang redundan **ditolak**, bukan hanya diberi peringatan. Begitu juga tanggal wafat sebelum tanggal lahir ditolak saat menambah/mengubah orang (saat impor hanya peringatan, §10).

### 3.3 ID

- ID baru dibuat aplikasi: `p_` + 8 karakter acak (dari `crypto.randomUUID()`), relasi: `r_` + 8 karakter acak.
- Saat impor, ID apa pun yang unik dan tidak kosong diterima (pengguna mungkin mengisi `1`, `2`, `3` manual di Excel). Jangan menulis ulang ID hasil impor.
- ID relasi boleh kosong di file impor; buat otomatis.

### 3.4 Contoh data

```json
{
  "format": "silsilah",
  "formatVersion": 2,
  "meta": { "title": "Keluarga Ahmad", "createdAt": "2026-11-26T02:00:00Z", "updatedAt": "2026-11-26T02:00:00Z", "appVersion": "0.1.0" },
  "persons": [
    { "id": "p_kakek01", "name": "Ahmad", "clan": "Harahap", "gender": "L", "birthDate": "1940", "deathDate": "2010" },
    { "id": "p_nenek01", "name": "Siti", "clan": "Lubis", "gender": "P", "birthDate": "1945" },
    { "id": "p_ayah001", "name": "Budi", "clan": "Harahap", "gender": "L", "birthDate": "1970" },
    { "id": "p_paman01", "name": "Joko", "clan": "Harahap", "gender": "L", "birthDate": "1973" },
    { "id": "p_ibu0001", "name": "Rina", "clan": "Siregar", "gender": "P", "birthDate": "1972" },
    { "id": "p_anak001", "name": "Andi", "clan": "Harahap", "gender": "L", "birthDate": "2000" },
    { "id": "p_kakaknk", "name": "Hasan", "clan": "Harahap", "gender": "L", "notes": "Kakak Ahmad; orang tua tidak tercatat" }
  ],
  "relations": [
    { "id": "r_1", "type": "spouse", "from": "p_kakek01", "to": "p_nenek01" },
    { "id": "r_2", "type": "parent", "from": "p_kakek01", "to": "p_ayah001" },
    { "id": "r_3", "type": "parent", "from": "p_nenek01", "to": "p_ayah001" },
    { "id": "r_4", "type": "parent", "from": "p_kakek01", "to": "p_paman01" },
    { "id": "r_5", "type": "parent", "from": "p_nenek01", "to": "p_paman01" },
    { "id": "r_6", "type": "spouse", "from": "p_ayah001", "to": "p_ibu0001" },
    { "id": "r_7", "type": "parent", "from": "p_ayah001", "to": "p_anak001" },
    { "id": "r_8", "type": "parent", "from": "p_ibu0001", "to": "p_anak001" },
    { "id": "r_9", "type": "sibling", "from": "p_kakaknk", "to": "p_kakek01" }
  ]
}
```

File ini juga disimpan di `public/samples/contoh-keluarga.json` dan dapat dimuat lewat tombol "Muat contoh" di layar kosong.

---

## 4. Query graf (diturunkan, tidak disimpan)

Semua di `src/graph/queries.ts`, berupa fungsi murni `(tree, id) => ...`. Bangun indeks sekali per perubahan data (`Map` parents/children/spouses/manualSiblings) agar query O(n).

| Fungsi | Hasil |
|---|---|
| `parentsOf(id)` | orang tua (semua `kind`) |
| `childrenOf(id)` | anak |
| `spousesOf(id)` | pasangan |
| `siblingsOf(id)` | saudara: punya ≥1 orang tua sama **atau** relasi `sibling` manual (transitif). Tandai `full` (semua orang tua biologis sama dan tidak kosong) vs `half`; saudara yang hanya terhubung lewat relasi manual bertipe `unknown` dengan tanda `manual`. |
| `ancestorsOf(id)` | semua leluhur (BFS ke atas lewat `parent`) |
| `descendantsOf(id)` | semua keturunan (BFS ke bawah) |
| `familySide(id, opts)` | himpunan untuk highlight, lihat §6 |
| `generationOf(id)` | kedalaman relatif, dipakai hanya untuk info, bukan layout |

---

## 5. Rendering graf

### 5.1 Pemetaan data → elemen Cytoscape (`src/graph/toCytoscape.ts`)

- **Node orang**: `id = person.id`, kelas `person`, `gender-L` / `gender-P` / `gender-X`, `lines-1` / `lines-2`, `deceased` bila ada `deathDate`. Lebar tetap (150 px); isi kartu:
  ```
  +----------------------+
  | Benedict Kenjiro     |   nama, rata kiri, maks. 2 baris (dibungkus per kata, sisanya "…")
  | Lehot                |
  +----------------------+   garis pemisah
  | 2002         [Lehot] |   tahun lahir–wafat (abu tipis, tidak tebal) · badge marga di kanan
  +----------------------+
  ```
  Tinggi node mengikuti jumlah baris nama (`data.h`, dari `nodeHeight()` di `placement.ts`). Pembungkusan nama memakai pengukur teks kanvas (di `render.ts`, diteruskan ke `toCytoscape`; tanpa kanvas dipakai estimasi). Tahun (`y:<id>`, kelas `node-text years-label`) dan badge marga (`b:<id>`, kelas `node-text clan-badge`) adalah node tampilan terpisah yang mengikuti posisi orangnya, ikut redup saat highlight, dan tidak ikut layout.
- **Node pernikahan (union)**: node kecil tak berlabel untuk setiap pasangan. `id = 'u:' + from + ':' + to` (sudah terurut). Kelas `union`.
  - Edge `pasangan → union` untuk kedua pasangan (kelas `spouse-edge`).
  - Edge `union → anak` untuk setiap anak yang **kedua** orang tuanya adalah pasangan ini (kelas `child-edge`).
- **Anak dengan dua orang tua yang tidak punya relasi `spouse`**: buat union implisit (`id = 'ui:' + a + ':' + b`, kelas `union implicit`, garis putus-putus).
- **Anak dengan satu orang tua tercatat**: edge langsung `orang tua → anak` (kelas `child-edge`).
- **Orang tua `adopted`/`step`**: edge langsung, kelas tambahan `adopted`/`step` (gaya garis putus-putus), tidak lewat union.
- **Saudara manual**: edge `sibling-edge` (garis putus-putus, tanpa panah). **Dikecualikan dari layout** — jalankan layout pada `cy.elements().not('.sibling-edge')`.
- Status `divorced`: union diberi kelas `divorced` (misal garis spouse putus-putus abu).

Union hanya ada di lapisan tampilan; tidak pernah disimpan ke file.

### 5.2 Layout (`src/graph/render.ts`)

- Default: `dagre`, `rankDir: 'TB'`, `nodeSep ≈ 40`, `rankSep ≈ 80`, `animate: false` untuk data besar (> 200 orang).
- Jika `positions` tersedia untuk semua node orang → pakai layout `preset` (posisi dari file). Node union diposisikan otomatis di titik tengah pasangannya, sedikit di bawah.
- Node baru tanpa posisi: tempatkan di dekat orang yang terkait (di bawah orang tua / di samping pasangan), tanpa menjalankan ulang layout keseluruhan.
- Tombol **"Rapikan"** menjalankan ulang dagre untuk seluruh graf (dengan konfirmasi bila ada posisi manual).
- Setelah pengguna selesai menyeret node (`dragfree`), simpan posisinya ke `tree.positions` (ini perubahan data → autosave + dirty).
- Pohon besar (> 200 orang): tanpa animasi transisi; saat geser/zoom Cytoscape memakai tekstur dan menyembunyikan tepi; label tidak digambar bila terlalu kecil dibaca (`min-zoomed-font-size`). Layout dagre pertama untuk 3.000 orang ±1,2 dtk (sekali saat muat/impor/Rapikan); file dengan `positions` lengkap memakai preset dan lebih cepat.
- Performa dijaga `tests/perf.test.ts` (pohon sintetis 3.000 orang dari `src/dev/bigTree.ts`): validasi, highlight, kandidat modal, edit/undo, serta ekspor+impor JSON/XLSX/CSV-ZIP masing-masing di bawah batas waktu. Cek invarian memakai indeks per pohon (`treeLookup` di `model/rules.ts`), bukan memindai semua relasi.
- Kendala yang diketahui: dagre kadang tidak menyejajarkan pasangan satu generasi jika hanya satu yang punya orang tua tercatat. Jika menjadi masalah, evaluasi `cytoscape-elk` (algoritma `layered`) sebagai pengganti.

### 5.3 Gaya

- Semua warna didefinisikan sekali di `src/ui/theme.ts` dan dipakai bersama oleh stylesheet Cytoscape dan kelas Tailwind (Cytoscape tidak membaca CSS, jadi gayanya diberikan via JS).
- Node orang: persegi membulat, warna aksen berbeda untuk L / P / X; `deceased` diberi border abu dan label sedikit pudar.
- State: `.selected` (border tebal aksen), `.highlighted`, `.dimmed` (opacity 0.15 untuk node dan edge).
- Palet antarmuka: netral `stone` dan aksen `brand` (teal, didefinisikan di `@theme` pada `src/styles.css`; `theme.accent` harus sama dengan `brand-700`). Gender: L = sky, P = rose, X = stone; avatar inisial di sidebar/panel memakai warna yang sama dengan node graf.
- Node graf: persegi membulat (`corner-radius` 10), label tebal; garis `taxi` bersudut membulat (`taxi-radius`); node terpilih diberi cincin aksen (`outline-*`).
- Kanvas: latar bertitik, kontrol zoom (perbesar, perkecil, paskan) di kanan bawah, legenda warna/garis di kiri bawah (layar ≥ 1280 px).
- Ikon: SVG garis buatan sendiri di `src/ui/icons.ts` (tanpa dependensi). Font: font sistem saja, karena aplikasi tidak boleh memuat aset dari jaringan saat runtime.

---

## 6. Highlight "pihak keluarga"

Interaksi:
- **Klik orang** → pilih orang tersebut, buka panel detail, dan jalankan highlight `familySide`.
- **Klik area kosong** atau `Esc` → hapus highlight dan seleksi.
- Toggle di toolbar: **"Sertakan pasangan (ipar/menantu)"** (default aktif).

Algoritma `familySide(p, { includeSpouses })`:

```
A  = ancestorsOf(p)
R  = {p} ∪ A
R  = R ∪ manualSiblingsClosure(R)          // saudara manual dari p dan setiap leluhur
S  = R ∪ descendantsOf(setiap anggota R)  // paman/bibi, sepupu, keponakan, keturunan p
if includeSpouses: S = S ∪ spousesOf(setiap anggota S)
```

- Elemen yang di-highlight: semua node di `S`, node union yang kedua pasangannya ada di `S` (atau satu pasangannya ada di `S` dan anaknya ada di `S`), serta edge yang kedua ujungnya ter-highlight.
- Semua elemen lain diberi kelas `dimmed`.
- Contoh: dari sudut pandang Andi, klik **Budi (ayah)** → menyala: Budi, Ahmad, Siti, Joko, Hasan, Andi, (Rina bila `includeSpouses`). Klik **Rina (ibu)** → menyala keluarga Rina; keluarga Ahmad tidak ikut kecuali Budi/Andi sebagai pasangan/keturunan.
- Panel detail menampilkan ringkasan: "12 orang di keluarga pihak Budi".

---

## 7. Antarmuka pengguna

Bahasa antarmuka: **English** (default) atau **Bahasa Indonesia**, lewat kamus `src/i18n` (lihat M10). Kode, nama variabel, dan komentar: bahasa Inggris.

### 7.1 Tata letak (desktop)

```
┌───────────────────────────────────────────────────────────────┐
│ Toolbar: [Judul pohon ✎]  Baru  Impor  Ekspor ▾  Rapikan       │
│          Sertakan pasangan [✓]        ● Belum diekspor         │
├────────────┬──────────────────────────────────┬───────────────┤
│ Sidebar    │                                  │ Panel detail  │
│ [Cari...]  │        Kanvas Cytoscape          │ (orang terpilih)│
│ + Orang    │                                  │               │
│ daftar     │                                  │               │
│ orang A–Z  │                                  │               │
└────────────┴──────────────────────────────────┴───────────────┘
```

- Desktop (≥ 768px): sidebar kiri dan panel detail kanan masing-masing dapat dibuka/ditutup lewat tombol di ujung kiri/kanan toolbar. Kanvas melebar mengisi ruang dan titik tengahnya dipertahankan. Status buka/tutup disimpan di `localStorage` kunci `silsilah:ui` (preferensi tampilan, terpisah dari autosave, tidak diekspor).
- Mobile (< 768px): sidebar dan panel menjadi drawer (geser dari kiri/kanan) yang dibuka lewat tombol di ujung toolbar, dengan latar gelap; tutup dengan ✕, ketuk latar, atau `Esc`. Memilih orang dari daftar menutup drawer kiri. Saat ada orang terpilih, pil "Lihat detail" di bawah kanvas membuka drawer kanan. Baru/Impor/Ekspor/Rapikan/Sertakan pasangan pindah ke menu "⋯"; undo/redo dan status ekspor tetap di toolbar. Status drawer tidak disimpan.
- Layar kosong (belum ada orang): ajakan "Tambah orang pertama", "Impor file", "Muat contoh".

### 7.2 Sidebar

- Kotak cari (filter nama, tidak peka huruf besar/kecil dan aksen).
- Daftar orang urut nama; klik = pilih + pusatkan kanvas ke orang tersebut (`cy.animate({ center })`).
- Tombol **+ Orang** → modal tambah orang.

### 7.3 Panel detail orang terpilih

- Form edit inline: nama, jenis kelamin, tanggal lahir, tanggal wafat, catatan. Simpan saat blur/Enter.
- Daftar relasi, masing-masing dapat diklik untuk pindah ke orang tsb:
  - Orang tua (disimpan), Pasangan (disimpan, dengan status), Anak (disimpan), Saudara (diturunkan + manual, tandai "manual" & "tiri/seayah/seibu" untuk half).
  - Setiap relasi tersimpan punya tombol hapus relasi.
  - Keterangan orang tua (`kind`) dan status pasangan (`status`) dapat diubah langsung dari daftar (lewat `ops.updateRelation`, divalidasi ulang seperti relasi baru).
- Tombol aksi: **Tambah pasangan**, **Tambah anak**, **Tambah orang tua**, **Tambah saudara**, **Hapus orang**.

### 7.4 Modal tambah relasi

- Dua tab: **"Orang baru"** (form singkat: nama, jenis kelamin, tahun lahir) dan **"Pilih yang sudah ada"** (daftar dengan pencarian, orang yang tidak valid disembunyikan/di-disable dengan alasan, misalnya akan membuat siklus).
- **Tambah anak** ketika orang terpilih punya:
  - tepat 1 pasangan → checkbox "Jadikan [nama pasangan] orang tua juga" (default tercentang);
  - > 1 pasangan → pilihan "Dari pasangan: [daftar] / tanpa pasangan".
  - Mendukung menambah **beberapa anak sekaligus** (beberapa baris nama dalam satu modal).
- **Tambah orang tua** ketika orang terpilih sudah punya 1 orang tua → checkbox "Jadikan pasangan dari [orang tua yang ada]" (default tercentang).
- **Tambah saudara** dengan orang tua tercatat → buat sebagai anak dari orang tua yang sama (bukan relasi `sibling` manual). Relasi manual hanya dibuat bila belum ada orang tua tercatat.
- Validasi dijalankan sebelum menyimpan; tampilkan pesan error di modal, jangan simpan data tidak valid.
- **Marga** (`clan`): tidak digabung ke nama ("Kenji Lehot" + badge "Lehot"). Diisi lewat dropdown lanjutan (ketik lalu pilih, atau ketik marga baru): grup hijau "Terakhir dipakai" (marga orang terakhir yang ditambahkan) di atas, lalu "Semua marga" A–Z. Baris anak/saudara baru default memakai marga orang terpilih. Badge tampil di sidebar, panel, dan graf (node tampilan `b:<id>` berbentuk pil di kanan bawah kartu, dipendekkan dengan "…" bila bertabrakan dengan tahun; mengikuti posisi orangnya, ikut redup saat highlight, tidak ikut layout, tidak diekspor ke data); pencarian sidebar juga mencocokkan marga.
- **Pilih yang sudah ada** memakai dropdown lanjutan yang sama (bukan radio): bila field Marga terisi (default marga orang terpilih), orang dengan marga itu tampil sebagai grup hijau di atas, sisanya di grup "Lainnya"; keduanya A–Z. Orang yang tidak valid tetap tampil redup dengan alasannya. Komponen: `src/ui/combobox.ts`; `Esc` pertama menutup dropdown, bukan modal.

### 7.5 Lain-lain

- **Undo/Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, juga `Ctrl+Y`; tombol di toolbar): riwayat snapshot data (maks. 50) di `store`. Semua `apply` tercatat, termasuk posisi hasil drag. Baru/impor/pulihkan (`replace`) memulai riwayat baru. Setelah undo/redo, `dirtySinceExport` dihitung ulang: kembali ke snapshot yang terakhir diekspor/diimpor berarti tidak dirty. Pintasan tidak aktif di kolom teks (undo bawaan browser) atau saat modal terbuka.
- Hapus orang memakai dialog konfirmasi buatan sendiri (bukan `window.confirm`), menyebut jumlah relasi yang ikut terhapus.
- Toast singkat untuk hasil aksi ("Diekspor sebagai keluarga-ahmad.xlsx").
- Aksesibilitas: semua tombol punya label, modal dapat ditutup dengan `Esc`, fokus terkunci di dalam modal.

---

## 8. Penyimpanan lokal dan peringatan keluar

### 8.1 Autosave (`src/persist/autosave.ts`)

- Setiap perubahan data → simpan `FamilyTree` sebagai JSON ke `localStorage` kunci `silsilah:autosave` (debounce 500 ms). Bungkus dengan `try/catch` (mode privat / kuota penuh) → bila gagal, tampilkan banner "Penyimpanan otomatis tidak tersedia, segera ekspor data Anda".
- Saat aplikasi dibuka dan ada autosave → dialog: "Lanjutkan pohon terakhir (*judul*, diubah *waktu*)?" [Lanjutkan] [Mulai baru]. "Mulai baru" tidak menghapus autosave sampai ada perubahan pertama pada pohon baru. Menutup dialog (Esc/klik di luar) sama dengan "Lanjutkan", karena pilihan itu tidak menghilangkan apa pun.

### 8.2 Penanda belum diekspor (dirty)

- `store.dirtySinceExport: boolean`. Menjadi `true` pada setiap perubahan data (termasuk posisi). Menjadi `false` setelah ekspor **yang bisa diimpor ulang** berhasil (XLSX, CSV-ZIP, JSON, PNG dengan data tersisip). Ekspor SVG/PNG tanpa data tidak mereset.
- Simpan juga di autosave agar bertahan saat reload.
- Indikator di toolbar: titik oranye "Belum diekspor" / centang hijau "Sudah diekspor".

### 8.3 Peringatan keluar (`src/persist/unloadGuard.ts`)

```ts
window.addEventListener('beforeunload', (e) => {
  if (!store.dirtySinceExport) return;
  e.preventDefault();
  e.returnValue = '';   // untuk browser lama
});
```

- Teks peringatan **tidak dapat dikustomisasi** (browser menampilkan pesan bawaan); jangan mencoba.
- Peringatan tidak dijamin muncul di perangkat mobile; autosave adalah pengaman utamanya.
- Tombol **Baru** dan **Impor** juga memakai dialog sendiri bila `dirtySinceExport`: "Pohon saat ini belum diekspor. [Ekspor dulu] [Lanjutkan tanpa ekspor] [Batal]". "Ekspor dulu" mengekspor XLSX (format utama), lalu melanjutkan aksi. Tombol Impor menampilkan dialog ini sebelum membuka pemilih file; impor lewat drag & drop menampilkannya setelah laporan impor dikonfirmasi.

---

## 9. Ekspor

Nama file default: slug judul + tanggal, misal `keluarga-ahmad-2026-11-26.xlsx`.

### 9.1 XLSX (format utama yang ramah manusia)

Sheet dan kolom (header dalam Bahasa Indonesia, huruf kecil, persis seperti ini):

**Sheet `Orang`**

| id | nama | marga | jenis_kelamin | tanggal_lahir | tanggal_wafat | catatan |
|---|---|---|---|---|---|---|
| p_kakek01 | Ahmad | Harahap | L | 1940 | 2010 | |

**Sheet `Relasi`**

| id | jenis | dari | ke | keterangan |
|---|---|---|---|---|
| r_2 | orang_tua | p_kakek01 | p_ayah001 | kandung |
| r_1 | pasangan | p_kakek01 | p_nenek01 | menikah |

Kolom `marga` ditambahkan di format v2 (opsional; file v1 tanpa kolom ini tetap diterima). Alias header: `clan`, `surname`, `family_name`.

**Sheet `Meta`** (dua kolom: `kunci`, `nilai`): `format`=`silsilah`, `format_version`=`2`, `judul`, `dibuat`, `diubah`, `app_version`.

**Sheet `Posisi`** (opsional): `id`, `x`, `y`.

Pemetaan nilai:

| Kolom | Nilai di file | Nilai internal |
|---|---|---|
| `jenis` | `orang_tua`, `pasangan`, `saudara` | `parent`, `spouse`, `sibling` |
| `keterangan` (orang_tua) | `kandung`, `angkat`, `tiri` | `biological`, `adopted`, `step` |
| `keterangan` (pasangan) | `menikah`, `cerai`, `cerai_mati` | `married`, `divorced`, `widowed` |
| `jenis_kelamin` | `L`, `P`, kosong/lainnya | `L`, `P`, `X` |

Aturan:
- Tanggal ditulis sebagai **teks** (sel bertipe string), bukan tipe tanggal Excel, agar tanggal parsial `1940` tidak berubah. Saat impor, jika sel bertipe tanggal Excel, konversi ke `YYYY-MM-DD`.
- ID juga ditulis sebagai teks agar `001` tidak menjadi `1`.
- Bekukan baris header dan atur lebar kolom agar nyaman dibaca.
- Pembacaan header tidak peka huruf besar/kecil dan spasi di tepi; terima juga alias bahasa Inggris (`name`, `gender`, `type`, `from`, `to`) agar toleran.
- Baris header dicari di 10 baris teratas (baris pertama yang memuat kolom wajib), sehingga judul bebas di atas tabel diabaikan. Sheet dikenali dari namanya (tidak peka huruf besar/kecil) atau, bila namanya lain, dari header-nya; sheet lain diabaikan dengan peringatan.
- SheetJS Community Edition tidak menulis *freeze pane*; baris header dibekukan dengan menyunting `<sheetView>` di XML tiap sheet setelah file dibuat.

### 9.2 CSV (dalam ZIP)

- Satu file `.zip` berisi `orang.csv`, `relasi.csv`, `meta.csv`, `posisi.csv` (opsional), kolom identik dengan sheet XLSX.
- Encoding UTF-8 **dengan BOM** agar Excel membaca karakter dengan benar; pemisah koma; nilai dikutip sesuai RFC 4180.
- Impor menerima: file `.zip`, **atau** beberapa file `.csv` yang dipilih sekaligus (dikenali dari nama file `orang`/`relasi`/`meta`/`posisi`, atau dari header kolomnya).
- Saat impor CSV, deteksi pemisah otomatis (`,` atau `;`) — Excel berlokal Indonesia sering menyimpan CSV dengan titik koma.

### 9.3 JSON

- Objek `FamilyTree` (§3.1) apa adanya, di-format rapi (indent 2). Ekstensi `.json`. Format paling lengkap dan menjadi acuan uji round-trip.

### 9.4 PNG

- `cy.png({ full: true, scale: 2, bg: '#ffffff' })`, pastikan highlight/dimmed dihapus sementara sebelum ekspor (atau beri opsi "ekspor dengan highlight saat ini"). Implementasi v1: highlight dan seleksi selalu dihapus sementara untuk PNG dan SVG, lalu dipulihkan.
- **Data tersisip**: sisipkan JSON `FamilyTree` ke chunk PNG `iTXt` (UTF-8) dengan keyword `silsilah`, ditulis sebelum chunk `IEND`, CRC dihitung ulang. Dengan begitu PNG dapat diimpor kembali. Implementasi manual di `src/io/png.ts` (tanpa dependensi; CRC32 sederhana).
- Opsi ekspor: "PNG (bisa diimpor ulang)" (default) dan "PNG gambar saja".

### 9.5 SVG

- Lewat `cytoscape-svg`, `full: true`. Hanya gambar; tidak dapat diimpor ulang. Paket ini tidak menyertakan tipe TypeScript; deklarasinya ada di `src/types/`. Ekstensinya dimuat saat ekspor SVG pertama.
- Ekspor gambar saja (SVG, PNG tanpa data) tidak mereset `dirtySinceExport`; toast menyebutkan bahwa file itu tidak bisa diimpor ulang.

---

## 10. Impor

Pipeline (`src/io/import.ts`):

```
File(s) → deteksi format → parse → normalisasi → validasi → laporan → konfirmasi → ganti store → render
```

1. **Deteksi** dari ekstensi dan isi: `.json`, `.xlsx`/`.xls`, `.zip`, satu/beberapa `.csv`, `.png`. Tolak format lain dengan pesan jelas.
2. **Parse** ke bentuk mentah (baris tabel / objek).
3. **Normalisasi** ke `FamilyTree`: trim string, petakan nilai Indonesia → internal (§9.1), urutkan `from`/`to` untuk `spouse`/`sibling`, buat ID relasi yang kosong, hapus baris benar-benar kosong.
4. **Validasi** (`src/model/validate.ts`), menghasilkan `{ errors: Issue[], warnings: Issue[] }`. Setiap `Issue` menyebut lokasi (sheet/file + nomor baris) dan pesan dalam bahasa antarmuka yang dipilih.

   **Error (impor dibatalkan):**
   - `format`/`format_version` tidak dikenali, atau versi lebih baru dari yang didukung aplikasi ("File dibuat dengan versi Silsilah yang lebih baru").
   - Tidak ada sheet/file `Orang` yang dapat dikenali, atau kolom wajib (`id`, `nama`; untuk Relasi `jenis`, `dari`, `ke`) tidak ada. Sheet/file `Relasi` yang tidak ada hanya peringatan (orang diimpor tanpa relasi).
   - Orang tanpa `id` atau tanpa `nama`; `id` orang ganda.
   - Relasi menunjuk ke `id` yang tidak ada; relasi ke diri sendiri; `jenis` tidak dikenal.
   - Siklus orang tua (sebutkan jalurnya: "Ahmad → Budi → Ahmad").

   **Peringatan (impor tetap bisa dilanjutkan):**
   - Lebih dari 2 orang tua kandung.
   - Relasi ganda (otomatis dibuang).
   - Relasi `saudara` manual yang redundan.
   - Anak lahir sebelum orang tuanya (bila tanggal tersedia); tanggal wafat sebelum lahir.
   - `jenis_kelamin` tidak dikenal → `X`; tanggal dengan format tidak dikenal → dikosongkan dan dicatat di `catatan`.
   - Posisi untuk `id` yang tidak ada (diabaikan).

5. **Laporan**: modal berisi ringkasan ("48 orang, 63 relasi") + daftar error/peringatan. Jika ada error → hanya tombol Tutup. Jika hanya peringatan → [Impor] [Batal].
6. **Ganti**: bila pohon saat ini `dirtySinceExport`, tampilkan dialog §8.3 terlebih dahulu. Setelah impor, `dirtySinceExport = false` (data identik dengan file di tangan pengguna).
7. Mendukung **drag & drop** file ke kanvas selain tombol Impor.

Migrasi: `src/io/migrate.ts` berisi `migrate(raw): FamilyTree` yang menaikkan file dari `formatVersion` lama ke versi terbaru secara berantai. v1 hanya mengembalikan apa adanya, tetapi kerangkanya harus ada sejak awal.

---

## 11. Struktur proyek

```
silsilah/
├── CLAUDE.md
├── docs/SPEC.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── samples/contoh-keluarga.json
├── src/
│   ├── main.ts                 # bootstrap: store, autosave, render, UI
│   ├── styles.css              # @import "tailwindcss"; + @theme
│   ├── model/
│   │   ├── types.ts
│   │   ├── store.ts            # state tunggal, subscribe/emit, dirtySinceExport, history
│   │   ├── ops.ts              # operasi murni: addPerson, updatePerson, removePerson, addRelation, removeRelation, setPosition
│   │   ├── ids.ts
│   │   └── validate.ts
│   ├── graph/
│   │   ├── index.ts            # bangun indeks relasi
│   │   ├── queries.ts
│   │   ├── toCytoscape.ts
│   │   └── render.ts           # init cytoscape, stylesheet, layout, highlight, event
│   ├── io/
│   │   ├── import.ts           # deteksi + pipeline
│   │   ├── normalize.ts
│   │   ├── migrate.ts
│   │   ├── json.ts
│   │   ├── xlsx.ts
│   │   ├── csv.ts
│   │   ├── png.ts              # tulis/baca chunk iTXt
│   │   ├── svg.ts
│   │   └── download.ts         # helper Blob → unduh
│   ├── persist/
│   │   ├── autosave.ts
│   │   └── unloadGuard.ts
│   └── ui/
│       ├── theme.ts
│       ├── dom.ts              # helper kecil membuat elemen
│       ├── toolbar.ts
│       ├── sidebar.ts
│       ├── panel.ts
│       ├── modals/ (addPerson.ts, addRelation.ts, confirm.ts, importReport.ts, restore.ts)
│       └── toast.ts
└── tests/
    ├── ops.test.ts
    ├── queries.test.ts
    ├── validate.test.ts
    ├── roundtrip.test.ts       # JSON/XLSX/CSV/PNG: ekspor → impor → deepEqual
    └── fixtures/
```

### Prinsip arsitektur

1. **Satu sumber kebenaran**: `store` menyimpan `FamilyTree`. Cytoscape hanya tampilan; tidak pernah dibaca sebagai sumber data (kecuali posisi setelah `dragfree`, yang langsung ditulis balik ke store lewat `ops.setPosition`).
2. **Lapisan murni tanpa DOM**: `model/`, `graph/queries.ts`, `graph/toCytoscape.ts`, `io/normalize.ts`, `io/migrate.ts`, `model/validate.ts`, serta fungsi serialisasi di `io/*.ts` dapat diuji di Vitest tanpa browser.
3. **Semua perubahan lewat `ops`**: setiap op mengembalikan `FamilyTree` baru (immutable) atau melempar `ValidationError`; `store.apply(op)` mencatat history, memperbarui `updatedAt`, set dirty, memicu autosave dan render.
4. **Render inkremental bila memungkinkan**: perubahan kecil (tambah/edit satu orang) memperbarui elemen terkait saja; render ulang penuh hanya setelah impor atau "Rapikan".

---

## 12. Tahapan pengerjaan dan kriteria selesai

Kerjakan berurutan. Setiap tahap selesai bila kriterianya terpenuhi, `npm run typecheck` dan `npm test` lolos.

| # | Tahap | Kriteria selesai |
|---|---|---|
| M1 | Scaffold | Vite + TS + Tailwind v4 berjalan; halaman kosong dengan layout 3 kolom; skrip `dev`, `build`, `preview`, `test`, `typecheck` ada. |
| M2 | Model & query | `types`, `ids`, `ops`, `validate`, `graph/index`, `queries` lengkap dengan tes: siklus ditolak, >2 orang tua kandung ditolak, `siblingsOf` full/half, `familySide` sesuai contoh §6. |
| M3 | Render graf | Data contoh tampil dengan union node, pasangan berdampingan, anak dari tengah pasangan; zoom/drag; posisi tersimpan setelah drag; tombol Rapikan. |
| M4 | Edit via UI | Sidebar, panel detail, modal tambah orang/relasi (termasuk banyak anak sekaligus & opsi pasangan otomatis), hapus orang/relasi, layar kosong + Muat contoh. |
| M5 | Highlight | Klik orang → highlight `familySide`; klik kosong/Esc reset; toggle "Sertakan pasangan". |
| M6 | Autosave & peringatan | Reload mengembalikan data; dialog lanjutkan; indikator dirty; `beforeunload` aktif hanya saat dirty; dialog sebelum Baru/Impor. |
| M7 | Ekspor/impor data | JSON, XLSX, CSV-ZIP: ekspor & impor; laporan validasi; drag & drop; tes round-trip lolos untuk ketiganya, termasuk file XLSX yang diedit manual (fixture dengan header alias & ID angka). |
| M8 | Ekspor gambar | PNG (dengan & tanpa data tersisip), SVG; impor PNG bersisip data; round-trip PNG lolos. |
| M9 | Penyempurnaan | Undo/redo, responsif mobile (drawer), aksesibilitas modal, performa (500 orang tetap lancar), README cara deploy. |
| M10 | Pilihan bahasa | Pengaturan bahasa antarmuka **Indonesia / English** (default English, pilihan disimpan di `silsilah:ui`; switch ID/EN di toolbar; ganti bahasa memuat ulang halaman dan memulihkan pohon dari autosave tanpa dialog, dan ditolak bila autosave tidak berfungsi). Semua teks UI, pesan validasi, laporan impor, dan toast lewat kamus terjemahan (mis. `src/i18n/id.ts`, `en.ts`), bukan string langsung di komponen. Header kolom dan nilai di file XLSX/CSV **tidak** ikut diterjemahkan (kontrak format, §9.1). Tes: setiap kunci ada di kedua bahasa. |

---

## 13. Pengujian

- **Unit (Vitest)**: semua fungsi murni di `model/`, `graph/`, `io/`.
- **Round-trip**: untuk setiap format yang bisa diimpor, `import(export(tree))` harus menghasilkan data yang setara dengan `tree` (abaikan `updatedAt`; urutan array dinormalkan sebelum dibandingkan).
- **Fixture manual**: `tests/fixtures/` berisi file XLSX/CSV "kotor" (header kapital, kolom tambahan, baris kosong, pemisah `;`, tanggal bertipe Excel) untuk menguji toleransi impor.
- **Uji manual di browser** setiap tahap UI: Chrome dan Firefox desktop, serta satu browser mobile untuk M9.

---

## 14. Build dan deploy

- `npm run build` → folder `dist/` berisi file statis.
- GitHub Pages: set `base: '/<nama-repo>/'` di `vite.config.ts` (atau via variabel env), deploy `dist/` dengan GitHub Actions.
- Netlify / Cloudflare Pages: build command `npm run build`, output `dist`.
- Tidak ada variabel rahasia; tidak ada panggilan jaringan saat runtime selain memuat aset situs sendiri.
