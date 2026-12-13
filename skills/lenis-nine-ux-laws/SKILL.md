---
name: lenis-nine-ux-laws
description: Integrasi Lenis smooth scrolling dan penerapan 9 Hukum UX untuk menyempurnakan alur antarmuka TOKO SAKALA tanpa mengubah logika inti domain.
---

# Skill: Lenis Smooth Scrolling & 9 Hukum UX (TOKO SAKALA)

Gunakan skill ini saat menyempurnakan antarmuka, alur interaksi, dan pengguliran (*scrolling*) pada aplikasi **TOKO SAKALA** (`apps/web`).

---

## 1. Aturan Wajib & Perlindungan Domain
1. **Baca Dokumen Proyek Terlebih Dahulu:** Periksa `AGENTS.md`, `DESIGN.md`, `apps/web/src/utils/motion.ts`, serta komponen gulir/*sheet*/*form* di `apps/web/src/` sebelum melakukan perubahan.
2. **Lindungi Logika Inti:**
   - **Jangan ubah** logika tutup periode keuangan, rumus perhitungan transaksi/stok, maupun validasi inti Zod.
   - **Jangan ubah** skema database/Drizzle maupun alur akses operator tanpa menambah hambatan *login*.
3. **100% Gratis & Tanpa Maskot:** Gunakan pustaka gratis (`lenis`), jaga *whitespace* lega, dan **jangan menambahkan** aset atau ilustrasi maskot baru pada ruang lingkup skill ini.

---

## 2. Integrasi Lenis & Isolasi Kontainer Gulir
1. **Setup Lenis di Root/Layout:**
   - Pasang *Lenis* pada *scroll* utama halaman secara bersih dengan *cleanup* lifecycle React yang rapi.
   - Hormati preferensi aksesibilitas `prefers-reduced-motion` (nonaktifkan atau kurangi *smooth scrolling* secara otomatis saat pengguna mengaktifkan *reduced motion*).
2. **Wajib `data-lenis-prevent` pada Kontainer Gulir Internal:**
   - Pasang atribut `data-lenis-prevent` pada seluruh elemen yang memiliki *scroll* internal agar tidak macet atau saling tarik dengan *scroll* halaman utama, meliputi:
     - *Bottom sheet*, *modal*, dan panel geser (`CatatBottomSheet.tsx`, `ReceiptReviewSheet.tsx`, `ResponsiveSheetImpl.tsx`, `PeriodManagementPanel.tsx`, laci riwayat/audit, dll.).
     - Daftar item panjang, tabel stok/riwayat/laporan, dan kontainer *overflow* vertikal/horizontal di dalam layar.
3. **Stabilitas Visual & Gestur:**
   - Pastikan tidak memicu *layout shift* (CLS), *scroll lock* permanen saat modal ditutup, maupun gangguan pada *pull-to-refresh* / gestur sentuh yang sudah berjalan.

---

## 3. Penerapan 9 Hukum UX di TOKO SAKALA

| No | Hukum UX | Prinsip Inti | Penerapan Konkret di TOKO SAKALA |
| :--- | :--- | :--- | :--- |
| **1** | **Jakob's Law** | Pengguna membawa kebiasaan dari aplikasi lain yang sudah akrab mereka gunakan. | Pertahankan pola navigasi tab, *sheet*, dan gestur gulir yang familiar bagi kasir/operator tanpa memaksakan pola interaksi asing. |
| **2** | **Hick's Law** | Semakin banyak pilihan muncul bersamaan, semakin lambat keputusan diambil. | Fokuskan setiap layar, *modal*, atau *sheet* pada **satu tombol aksi utama** yang jelas; pisahkan aksi sekunder atau berisiko. |
| **3** | **Fitts' Law** | Tombol yang cukup besar di area jangkauan jari/ibu jari paling mudah ditekan. | Tempatkan tombol aksi utama (misalnya *Simpan Transaksi*, *Konfirmasi Draf*, *Tutup Periode*) di area bawah yang ergonomis dengan area sentuh memadai. |
| **4** | **Von Restorff Effect** | Elemen yang tampil paling berbeda/menonjol paling mudah diingat dan diperhatikan. | Sorot secara kontras **hanya** baris atau isian yang memang butuh perhatian khusus (seperti baris hasil *scan* struk berstatus `needsReview` atau selisih angka). |
| **5** | **Doherty Threshold** | Umpan balik yang muncul di bawah `0,4 detik` terasa instan bagi pengguna. | Tampilkan respons visual segera (indikator proses, status aktif, atau *toast* ringan) tepat saat tombol ditekan, *sheet* dibuka, atau pemindaian dimulai. |
| **6** | **Miller's Law** | Kapasitas memori kerja manusia terbatas saat mengolah banyak hal sekaligus. | Pecah *form* panjang, tinjauan draf nota multi-baris, dan langkah tutup periode menjadi tahap-tahap ringkas yang mudah dicerna. |
| **7** | **Goal-Gradient Effect** | Dorongan menyelesaikan tugas meningkat saat progres terlihat bergerak maju. | Sediakan indikator langkah atau progres tinjauan yang jelas (misalnya jumlah baris selesai dicek atau tahapan tutup periode) yang mulai terisi sejak awal. |
| **8** | **Aesthetic-Usability Effect** | Antarmuka yang rapi, teratur, dan lega terasa lebih mudah digunakan. | Pertahankan *whitespace* yang lapang, perataan angka/tabel yang konsisten, radius/garis batas seragam sesuai `DESIGN.md`, dan hindari keramaian visual. |
| **9** | **Peak-End Rule** | Pengguna paling mengingat momen puncak dan penutup dari sebuah alur. | Akhiri alur penting (simpan nota OCR, catat transaksi, atau tutup periode) dengan ringkasan status yang tuntas, jelas, serta opsi *undo*/audit yang aman. |

---

## 4. Checklist Verifikasi Sebelum Selesai
- [ ] *Lenis* aktif pada halaman utama dan otomatis berhenti/menyesuaikan saat `prefers-reduced-motion` aktif.
- [ ] Seluruh *sheet*, *modal*, laci, dan tabel panjang memiliki `data-lenis-prevent` dan bisa digulir mulus di layar sentuh maupun *mouse wheel*.
- [ ] Setiap layar/sheet memiliki hirarki satu aksi utama yang ergonomis, sorotan item bermasalah yang jelas, respons cepat, dan penutup alur yang tuntas.
- [ ] `typecheck`, *lint*, dan seluruh pengujian berjalan bersih (**0 error**, **0 regresi**).
