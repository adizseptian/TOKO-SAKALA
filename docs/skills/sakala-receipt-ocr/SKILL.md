---
name: sakala-receipt-ocr
description: Aturan baku engine OCR nota multi-model tier gratis (Gemini dinamis + Groq opsional + Konverter Dokumen 0-token + Tesseract.js + Parser Teks), pra-pemrosesan tajam WebP Process & Discard + Vertical Tiling, matriks koreksi karakter OCR, kamus grosir Indonesia & 5 pola tata letak, serta integrasi penuh alur Belanja, Stok Masuk, dan Tambah Produk Baru TOKO-SAKALA.
---

# TOKO SAKALA — Receipt OCR Multi-Model, Kamus Grosir & Pemetaan Field Baku (`sakala-receipt-ocr`)

Skill ini aktif otomatis setiap kali menangani alur **Belanja**, **Produk Baru**, **Stok Masuk**, atau **OCR Nota** pada `apps/web/` dan `apps/server/`, berdampingan dengan `sakala-shop-rules`, `baseline-ui`, `fixing-accessibility`, dan `verification-before-completion`. Kontrak inti `packages/core/*` dan `db/neon/*` tidak boleh diubah.

## 1. Aturan Keras, Gratis & Keamanan Data

- **100% Gratis & Tanpa Kartu Pembayaran:**
  - Layer 1 menggunakan Google AI Studio Free Tier (`GEMINI_API_KEY`, nama model dinamis dari `process.env.GEMINI_MODEL` dengan default `'gemini-4-hydrogen'`, fallback `'gemini-3.1-flash-lite'` atau `process.env.GEMINI_FALLBACK_MODEL`) dan thinking level/budget hemat token melalui `POST /api/receipt-ocr`.
  - Cadangan cloud opsional menggunakan **Groq Free Tier** (`GROQ_API_KEY` + `GROQ_VISION_MODEL` via REST API `https://api.groq.com/openai/v1/chat/completions`) bila kuota Gemini padat/offline.
  - Layer lokal 0-token di browser memakai konverter dokumen (`xlsx`, `pdfjs-dist`, `mammoth`) untuk berkas digital, **`Tesseract.js`**, serta parser deterministik (`receiptParser.ts`).
  - Seluruh API key hanya dibaca di server (`process.env.*`), tidak pernah diekspos ke bundle browser (`VITE_*`).
- **Kebijakan Opsi A — Process & Discard (`0 MB` Media Permanen):**
  - Foto nota, potongan *tile*, dan file dokumen hanya hidup di RAM selama sesi scan dan tinjauan kasir.
  - `cleanupReceiptDraft()` wajib dipanggil setelah simpan atau tutup untuk menjalankan `URL.revokeObjectURL()` dan menghapus seluruh `blob`, `sourceBlob`, `tiles`, serta `base64Data` dari memori.
- **Anti-Bloat Neon PostgreSQL:**
  - Dilarang menyimpan biner gambar (`BYTEA`) maupun `base64` ke Neon PostgreSQL atau `IndexedDB`. Ledger hanya menerima JSON terstruktur hasil verifikasi kasir.
- **Advisory-Only (`AGENTS.md`):**
  - Hasil OCR selalu berupa draf yang 100% bisa diedit manual dan wajib dikonfirmasi kasir sebelum masuk ledger.

## 2. Pra-Pemrosesan Gambar Tajam, EXIF & Vertical Tiling (`receiptImageOptimizer.ts`)

- **EXIF Auto-Orientation:** Baca tag orientasi EXIF JPEG (nilai `1..8`) agar foto nota miring atau terbalik otomatis tegak sebelum diproses.
- **Penajaman Visual Termal / NCR:** Terapkan Grayscale + Luminance Contrast Stretch (histogram 2%–98% agar tinta pudar kertas termal/NCR/tulisan tangan pekat di atas latar putih bersih) dan ringan **Unsharp Mask Sharpening** (default aktif, dapat dialihkan ke warna asli lewat tombol **Coba Warna Asli**).
- **Kompresi WebP & Vertical Tiling:**
  - Dimensi standar dikecilkan proporsional ke lebar maksimal `1200px` dan di-encode ke `image/webp` kualitas `0.72` (target `60–110 KB`).
  - Untuk struk termal sangat panjang (`tinggi / lebar > 2.4`), potong gambar menjadi 2–3 potongan vertikal (**Vertical Tiling**) dengan **15% overlap** agar angka dari bagian atas hingga baris `Total` paling bawah tetap terbaca tajam.
- **Konverter Dokumen Digital 0-Token (`documentToMarkdown.ts`):**
  - File `.xlsx`/`.csv` (`xlsx`), `.pdf` berteks digital (`pdfjs-dist`), dan `.docx` (`mammoth`) diekstrak menjadi teks tabel bersih langsung di browser tanpa memanggil API AI Vision.

## 3. Mesin OCR Multi-Model, Konteks Katalog & Self-Healing Prompt

- **Injeksi Konteks Katalog:** Sertakan maksimal **200 nama produk aktif** dari katalog toko agar AI dapat mencocokkan singkatan terpotong pada bon dengan barang nyata toko.
- **5 Ekosistem Cetak & Self-Healing Math:** System prompt mewajibkan AI memahami struk Thermal POS 58/80mm, Impact Dot-Matrix NCR (abaikan garis vertikal `|` di tepi angka), Faktur Komputer/PDF (pisahkan kolom kode SKU 8–13 digit dari qty), Slip EDC/ATM, dan Bon Kontan Tulisan Tangan + Stempel Karet; memeriksa `qty × buyPrice = lineTotal` (memperbaiki salah baca digit `0/O`, `1/I/l/|`, `8/B`, `5/S`, `2/Z`, `6/G`); serta menggabungkan item potongan *Vertical Tiling* tanpa duplikasi area overlap.

## 4. Matriks Pemulihan Karakter, Notasi Dagang, Kamus Grosir & 5 Pola Tata Letak (`receiptParser.ts`)

1. **OCR Character Confusion Matrix (di dalam token numerik):**
   - `O/D/Q/C -> 0`, `I/l/!/] -> 1`, `B/& -> 8`, `S/s -> 5`, `Z/z -> 2`, `G/b -> 6`.
   - Buang pembatas tabel pracetak `|` (`|112.000 -> 112000`), normalkan prefiks `Kp`/`8p`/`Rp.`/`IDR`, dan buang desimal sen `.00` / `,00` di ujung kanan sebelum membuang pemisah ribuan.
2. **Notasi Matematika & Istilah Dagang Indonesia:**
   - **Shorthand Ribuan (`< 500`):** Jika kemasan besar (`Dus`, `Karton`, `Ball`, `Pack`) memiliki harga satuan `< 500` (misal `2 dsn Indomie @ 112 = 224` atau `4,5`), tandai **`needsThousandsSuggestion = true`** agar tinjauan kasir menawarkan tombol koreksi 1-ketuk **`× 1.000`**.
   - **Pecahan Kemasan (`2/6` atau `2 dsn + 6 pcs`):** Hitung total masuk sebagai `(2 × isiPerKemasan) + 6 pcs` (tetap simpan informasi `extraLoosePcs` secara akurat).
   - **Harga Ganda (`@ 2.800 / 112.000`):** Pilih nominal yang paling cocok dengan `qty × harga = lineTotal`.
   - **Diskon Bertingkat (`Disc 5% + 2%` atau `5+2`):** Terapkan berjenjang `harga × (1 - 0.05) × (1 - 0.02)`.
   - **Barang Bonus / Gratis (`10+1`, `F.O.C`, `BNS`, atau `Rp 0`):** Masukkan stok fisik dengan `modalPerKemasan = 0` (`isFreeBonus = true`) agar stok bertambah dan HPP rata-rata tertimbang turun akurat.
   - **Filter Administratif & Footer Nota:** Abaikan baris `Subtotal`, `Total`, `Tunai`, `Cash`, `Transfer`, `Tempo`, `JT`, `DP`, `DPP`, `PPN`, `Pembulatan`, `Kembali`, `Terbilang`, `SJ`, `PO`, `Hormat Kami`, namun tangkap `Diskon Nota` & `Ongkir / Biaya Kuli` ke ringkasan nota.
3. **Pemetaan Tepat ke 7 Klasifikasi Kemasan & 6 Kategori Baku:**
   - **`Dus`**: `DSN`, `DUS`, `DS` (default `24`)
   - **`Karton`**: `KRT`, `KRTN`, `CTN`, `BOX`, `BX`, `GROS`, `GRS` (`144`)
   - **`Pack`**: `PAK`, `PCK`, `PK`, `SLP` (`10`), `LSN`/`DZ` (`12`), `KDI` (`20`)
   - **`Toples`**: `TPL`, `TOP` (default `20`)
   - **`Renceng`**: `RCG`, `RTG`, `RENC` (default `10`)
   - **`Ball`**: `BAL`, `BL`, `BALL`, `SAK`, `ZAK`, `KRG` (default `10`)
   - **`Eceran (1 pcs)`**: `PCS`, `BH`, `BTR`, `BKS`, `BTL`, `SCH`, `KLG`, `PCH`, `TB`, `GLS`, `LBR`, `JRG`, `GLN` (`1`)
   - **6 Kategori**: `Makanan`, `Minuman`, `Snack`, `Seduhan`, `Rokok`, `Lainnya` (sesudah ekspansi singkatan grosir `IDM`, `SDP`, `SKS`, `MYK/MG`, `GLP`, `TRG`, `TLR`, `KCP`, `KPI`, `SKM`, `AMDK`, `RKK/FTR/KRTK/MLD`, `SBN`, `DTR`, `SHP`, `PSG`, `TSU`, `GRG`, `RBS`, `BWG`, `AYM`, `RND`, `PDS`, `CKLT`, `KJU`, `RFL`, `KCL/SDG/BSR/JMB`).
4. **5 Pola Tata Letak (`parseReceiptText`):** Tabular 1-Baris (Faktur/PDF buang SKU kiri), Thermal 2-Baris Bertingkat, 3-Baris Diskon Item (`DISKON ITEM (3.000)` / `-3.000`), Baris Bebas Tulisan Tangan (`qty sat nama @harga = total`), dan Rincian Chat WA Agen (`-`, `*`, `•`, `1.`).

## 5. Konsolidasi UI (`Belanja` & `Tambah Produk Baru`) + Standar Aksesibilitas

- **Titik Masuk:** Tombol **`Isi dari Nota / Struk`** pada modal **`Tambah Produk Baru`** dan **`Baca Nota / Struk`** pada alur **`Belanja`** mendukung Foto Kamera, Pilih Galeri, **File Excel/PDF/Word**, serta Tempel Teks Nota/WA.
- **Alur Tunggal vs Mixed-Cart:**
  - 1 item baru pada modal `Tambah Produk Baru` mengisi langsung field 1–5 + info supplier/tanggal nota dapat diedit + sorot wajib **`Harga Jual (Rp/pcs) *`**.
  - Banyak barang / campuran membuka **Bottom Sheet Tinjauan & Edit Nota** dengan scrim solid (`backdrop-filter: none`), lencana sumber pembaca (**AI Gemini** / **Groq AI** / **Pembaca Offline**), peringatan duplikasi nama inline, tombol koreksi **`× 1.000`** bila terdeteksi shorthand ribuan, pengalih mode `Restock` (`SearchableCombobox`) vs `Produk Baru`, dan simpan atomik ke ledger + `cleanupReceiptDraft()`.
- **Target Sentuh & Tipografi:** Minimal `44×44px`, angka `tabular-nums`, teks minimal `12px`, tanpa `backdrop-blur`, tanpa `IndexedDB`, tanpa scan barcode.
