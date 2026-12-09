---
name: sakala-receipt-ocr
description: Aturan baku pemindaian nota/kwitansi belanja (AI Tier Gratis + Tesseract.js + Parser Teks), kompresi WebP sementara Process & Discard (0 MB permanen), serta pemetaan langsung ke 6 kategori, 7 kemasan, modal per pcs, dan alur Belanja / Tambah Produk Baru TOKO-SAKALA.
---

# TOKO SAKALA — Receipt OCR & Pemetaan Field Baku (`sakala-receipt-ocr`)

Skill ini mengunci kontrak fitur **Baca Nota / Kwitansi Belanja** pada `apps/web/` dan `apps/server/` tanpa mengubah `packages/core/*` maupun `db/neon/*`.

## 1. Aturan Keras & Keamanan Data

- **100% Gratis & Server-Only Secret:**
  - Layer 1 menggunakan Google AI Studio Free Tier (`@google/genai`, model `gemini-4-hydrogen`) melalui endpoint server `POST /api/receipt-ocr`.
  - `GEMINI_API_KEY` hanya dibaca via `process.env.GEMINI_API_KEY` di `apps/server/`. Dilarang keras menaruh API key di `VITE_*` atau kode browser.
  - Layer 2 fallback otomatis di browser memakai `Tesseract.js` + parser teks nota/WhatsApp (`receiptParser.ts`).
- **Kebijakan Opsi A — Process & Discard (`0 MB` Media Permanen):**
  - Gambar nota hanya hidup di RAM selama sesi scan & tinjauan kasir.
  - Fungsi `cleanupReceiptDraft()` wajib dipanggil setelah transaksi tersimpan maupun saat modal/sheet ditutup untuk menjalankan `URL.revokeObjectURL()` dan mengosongkan buffer/blob gambar dari memori.
- **Anti-Bloat Neon PostgreSQL:**
  - Dilarang menyimpan biner gambar (`BYTEA`) atau string `base64` ke Neon PostgreSQL atau `localStorage`/`IndexedDB`. Ledger hanya menerima JSON terstruktur hasil verifikasi kasir.
- **Advisory-Only (`AGENTS.md`):**
  - Hasil OCR bersifat saran awal dan **tidak pernah** langsung menyimpan transaksi ke ledger tanpa pemeriksaan dan konfirmasi manual kasir.

## 2. Pemetaan Kategori & Ikon Otomatis (6 Kategori Baku)

Setiap item berstatus `NEW_PRODUCT` wajib dipetakan tepat ke salah satu dari 6 kategori resmi:
- `Makanan` (mi instan, beras, bumbu dapur, minyak goreng, gula, sarden, kecap, saos, sembako)
- `Minuman` (air mineral, teh botol/kemasan siap minum, susu UHT/kaleng, isotonik, soda, sirup cair)
- `Snack` (biskuit, keripik, wafer, permen, cokelat, roti kemasan, kacang)
- `Seduhan` (kopi saset, teh celup/serbuk, minuman serbuk seduh, susu bubuk saset, jahe/cereal saset)
- `Rokok` (rokok kretek, filter, mild, cerutu)
- `Lainnya` (sabun, deterjen, tisu, plastik, korek, barang non-kategori di atas)

Frontend langsung memicu `ProductSemanticIcon` bawaan berdasarkan `namaProduk` + `kategori`.

## 3. Pemetaan Klasifikasi Kemasan (7 Opsi Baku)

Normalisasikan satuan nota grosir/toko tepat ke 7 label form **Tambah Produk Baru**:

| Alias Nota / Kwitansi | Klasifikasi Kemasan Baku | Default `isiPerKemasanPcs` |
|---|---|---|
| `dsn`, `dus` | **`Dus`** | `24` (bila jumlah isi tidak tertulis di nota) |
| `pak`, `pack`, `slop` | **`Pack`** | `12` |
| `lsn`, `lusin` | **`Pack`** | **`12`** |
| `tpl`, `toples` | **`Toples`** | `20` |
| `rcg`, `renceng`, `rtg` | **`Renceng`** | `10` |
| `bal`, `ball` | **`Ball`** | `10` |
| `krtn`, `karton`, `box` | **`Karton`** | `40` |
| `pcs`, `btr`, `bks`, `btl`, `bh`, `ecer` | **`Eceran (1 pcs)`** | **`1`** |

## 4. Pemetaan Field Form, Validasi & Pembulatan

- **`jumlahKemasanDibeli`**: kuantitas kemasan yang dibeli pada nota (integer positif).
- **`isiPerKemasanPcs`**: ekstrak angka isi bila tertera di nota (contoh: `@24`, `isi 40`, `24pcs`, `x12`). Jika tidak tertulis, gunakan default kemasan dan **tandai `needsPackSizeCheck = true`** agar form/review menyorot stepper `-` / `+` untuk dicek kasir.
- **`modalPerKemasan`**: harga beli per 1 kemasan (atau turunan dari `subtotalBaris / jumlahKemasanDibeli`). Modal per pcs (`Math.floor(modalPerKemasan / isiPerKemasanPcs + 0.5)`) dihitung menggunakan helper/alur yang sejalan dengan `calculatePurchasePreview` dari `packages/core`.
- **`hargaJualPerPcs`**: dikosongkan (`null` / `''`) pada produk baru dan wajib disorot agar kasir mengisi harga jual sebelum menyimpan (`Estimasi untung` dihitung real-time begitu diisi).
- **Math Sanity Check (`Periksa angka`)**: beri lencana peringatan lembut **`Periksa angka`** apabila `jumlahKemasanDibeli * modalPerKemasan` berbeda signifikan dari subtotal baris, atau penjumlahan subtotal baris berbeda dari grand total nota.

## 5. Kompresi Gambar Sementara (`receiptImageOptimizer.ts`) & Kamera Langsung

- Resize proporsional lebar maksimal `1200px` (mendukung rotasi `0°/90°/180°/270°`).
- Konversi *grayscale* kontras tinggi secara default, dengan opsi tombol **Coba Warna Asli** dan **Putar 90°** memakai `sourceBlob` sementara di RAM.
- Encode `image/webp` kualitas `0.72` (target `60–110 KB`, batas kirim server `<= 1.2 MB` base64).
- Wajib panggil `cleanupReceiptDraft()` saat selesai simpan, klik Buang, atau batal/tutup sheet untuk menghapus `blob`, `sourceBlob`, `base64Data`, dan mencabut Object URL.
- Pemicu unggah dipisah: **Foto Kamera** (`<input capture="environment">` di ponsel atau Live Viewfinder `getUserMedia` di desktop) dan **Pilih Galeri** (`<input accept="image/*">` tanpa `capture`).

## 6. Alur Integrasi UI (TOKO MODE)

1. **Dari Form `Tambah Produk Baru`:** tombol **`Isi dari Nota / Struk`** (Foto Kamera, Pilih Galeri, atau Tempel Teks Nota/WA).
   - **1 item baru:** langsung mengisi Langkah 1 (`Nama Produk *`), Langkah 2 (`Kategori & Ikon`), Langkah 3 (`Klasifikasi Kemasan`), Langkah 4 (`Jumlah Kemasan Dibeli` & `Isi per Kemasan`), serta Langkah 5 (`Modal/[Kemasan]`), sedangkan `Harga Jual (Rp/pcs) *` dibiarkan kosong & disorot.
   - **Lebih dari 1 item atau ada item katalog lama:** membuka **Bottom Sheet Tinjauan & Edit Nota** secara utuh.
2. **Dari Alur `Belanja` (`CatatBottomSheet` & `CatatScreen`):** tombol **`Baca Nota / Struk`** membuka input Foto Kamera, Pilih Galeri, atau Tempel Teks Nota/WA dan mengarahkan hasil ke **Bottom Sheet Tinjauan & Edit Nota**.
3. **Standar Aksesibilitas:** Scrim gelap solid (`backdrop-filter: none`), target sentuh minimal `44×44px`, angka `tabular-nums`, teks minimal `12px`, tanpa `IndexedDB` atau barcode scanner.
