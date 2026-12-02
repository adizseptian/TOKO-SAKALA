# Decision Register — TOKO SAKALA

Labels:
- **LOCKED**: explicitly locked in product principles or reiterated as a hard rule.
- **AGREED DIRECTION**: chosen direction, while implementation details may still be open.
- **PENDING / NOT FINAL**: must not be implemented as a settled fact until the source documents are reconciled and approved.
- **NOT TESTED**: code/docs alone do not prove this behavior works.

## LOCKED product rules

1. Product principle: “Jangan membuat pengguna memahami sistem. Buat sistem yang memahami pengguna.”
2. Users record real-world events; the system calculates and explains.
3. Stock balance is the user input; sold units are derived only when justified.
4. Restock does not automatically create a new reporting period.
5. Historical purchase prices, package content, and selling prices are preserved.
6. A stock discrepancy is not silently treated as a sale.
7. Profit, store cash, and deposits are separate concepts.
8. Important numbers must be explainable.
9. AI/OCR may propose data but may not commit silently or become the source of truth.
10. Important changes must be auditable; closed history cannot be silently rewritten.
11. No event means no forced user task.
12. UI language is Indonesian and everyday; accounting terminology is hidden from the primary interface.
13. Average moving cost is preferred over FIFO due to checkpoint-based sales estimation.
14. Units with unknown modal stay separate and cannot be assigned invented modal.
15. A purchase is inventory, not automatically an operating expense.
16. Product damage, goods used by the shop, and unknown stock loss are separate events.
17. Event chronology and accounting periods are separate: store cash is cumulative, report periods are windows.
18. One pure calculation engine must power preview, save validation, dashboard and reports.

## AGREED DIRECTION (Status Rekonsiliasi & Status Aktif)

- **DR-001 [SUPERSEDED by DR-007]**: ~~Design: dark-first, Deep Teal + Warm Ivory; avoid violet.~~
  - *Status*: **SUPERSEDED** pada revisi TOKO MODE v2.1.
  - *Pengganti*: DR-007 menetapkan arah visual aktif adalah **TOKO MODE** (`#FFFDF6` paper, `#20211F` ink, `#FF5A1F` orange, `#D7FA4A` lime, `#2958E8` cobalt).
- **DR-002 [SUPERSEDED by DR-008]**: ~~Starter stack: Next.js App Router, PostgreSQL, Supabase.~~
  - *Status*: **SUPERSEDED** sesuai keputusan pemilik proyek (anggaran Rp0, single user).
  - *Pengganti*: DR-008 menetapkan arsitektur aktif adalah **React + Vite + TypeScript starter** dengan **Google Drive REST API v3** sebagai penyimpanan utama di sisi browser client.
- **DR-003 [SUPERSEDED by DR-008 & DR-009]**: ~~Personal/local-first app with no login is current intended usage; do not expose publicly.~~
  - *Status*: **SUPERSEDED**.
  - *Pengganti*: Single Google Account authentication (`drive.file` scope) untuk akses aman Google Drive pemilik.
- **DR-004 [AKTIF]**: App sections: Beranda, Catat Belanja, Cek Sisa Stok, Setoran Karyawan, Lainnya / Pengaturan; Asisten default OFF.
- **DR-005 [AKTIF]**: Integer rupiah non-negatif dan kuantitas integer per satuan kemasan fisik yang terpisah (tidak menjumlahkan pcs + kg + dus + botol).
- **DR-006 [AKTIF]**: Modal yang tidak diketahui tetap disimpan `null`, bukan dipalsukan menjadi `0`.

---

## KEPUTUSAN BARU (RECONCILED & LOCKED)

### DR-007: Arah Desain Aktif — TOKO MODE v2.1 (LOCKED)
- **Status**: LOCKED (Menggantikan DR-001).
- **Isi Keputusan**: Seluruh antarmuka toko berpedoman pada TOKO MODE:
  - Kertas / Latar Utama: `#FFFDF6` (Paper)
  - Tinta / Teks & Garis Batas: `#20211F` (Ink, 1.5px border solid)
  - Aksen Utama: `#FF5A1F` (Orange)
  - Aksen Sekunder / Badge Lengkap: `#D7FA4A` (Lime)
  - Aksen Tersier / Badge Info: `#2958E8` (Cobalt)
- **Alasan**: Terbukti lebih ramah bagi pemilik toko di warung/toko kelontong, kontras tinggi di bawah sinar matahari langsung, dan telah disetujui dalam Mockup v2.0 & Prototype HTML.

### DR-008: Backend Utama — Google Drive REST API v3 & Anggaran Rp0 (SUPERSEDED)
- **Status**: SUPERSEDED oleh DR-011 & DR-012.
- **Isi Keputusan**:
  - Penyimpanan data utama yang sebelumnya dialokasikan ke Google Drive REST API v3 kini dialihkan ke arsitektur **Offline-First IndexedDB** (lokal) dan **Supabase PostgreSQL** (cloud sync).
  - Google Drive adapter tetap dipertahankan sebagai opsi pencadangan manual / bencana sekunder (Rp0).
- **Alasan**: Google Drive API membutuhkan latensi jaringan tinggi, tidak mendukung query terstruktur per-tabel, dan rentan terhadap koneksi warung yang lambat/mati saat jam kerja kasir.

### DR-009: Mekanisme Pencadangan & Pemulihan — Manual dengan Safe Snapshot (SUPERSEDED)
- **Status**: SUPERSEDED oleh DR-011 & DR-012.
- **Isi Keputusan**:
  - Mekanisme cadangan manual Google Drive disempurnakan dengan dukungan multi-cloud: Ekspor/Impor JSON lokal, snapshot IndexedDB otomatis, serta cadangan cloud Supabase Storage (bucket `backups`) dan tabel `backup_registry`.
  - **Safe Snapshot Enforcement** tetap diwajibkan: pemulihan otomatis dibatalkan jika snapshot pengaman gagal dibuat.
- **Alasan**: Menjamin portabilitas data bebas platform dan mencegah lock-in.

### DR-010: Dokumentasi Audit Permanen — HASIL AUDIT.md (LOCKED)
- **Status**: LOCKED.
- **Isi Keputusan**:
  - Berkas `HASIL AUDIT.md` (dan mirror `HASIL_AUDIT.txt`) di root repository berfungsi sebagai buku jurnal audit teknis permanen.
  - Setiap temuan audit diklasifikasikan dengan kode unik (AUD-001 s/d AUD-016) dan status (OPEN, IN_PROGRESS, RESOLVED, UNVERIFIED, BLOCKED).
  - Catatan sesi audit masa lalu tidak boleh dihapus pada sesi baru, melainkan ditambahkan secara berurutan dengan stempel waktu dan ID sesi unik.
- **Alasan**: Memastikan integritas rekam jejak teknis, akuntabilitas keputusan arsitektur, dan kepatuhan terhadap aturan bisnis.

### DR-011: Arsitektur Penyimpanan Offline-First — IndexedDB Lokal + Supabase PostgreSQL Sync + Google Drive / JSON Backup (SUPERSEDED by DR-017)
- **Status**: SUPERSEDED. Keputusan historis ini tidak lagi menjadi arsitektur aktif.
- **Isi Keputusan**:
  - **Penyimpanan Primer**: Menggunakan **IndexedDB** di peramban pengguna sebagai penyimpanan lokal *offline-first*. Seluruh transaksi (belanja, stok, setoran, biaya toko) disimpan seketika ke IndexedDB tanpa bergantung pada ketersediaan koneksi internet. Menggunakan `navigator.storage.persist()` untuk mencegah penghapusan otomatis oleh peramban.
  - **Sinkronisasi Cloud & Idempotensi**: Menggunakan **Supabase PostgreSQL** (Free Tier Rp0) untuk sinkronisasi otomatis dua-arah ketika perangkat sedang online melalui antrean mutasi outbox (`outbox_queue`). Setiap mutasi dilengkapi `idempotencyKey` dan `deviceId` untuk mencegah duplikasi data transaksi.
  - **Deteksi Konflik Eksplisit**: Resolusi konflik berbasis perbandingan versi data inkremental dan stempel waktu, menolak *Last-Write-Wins* (LWW) diam-diam yang berisiko menghilangkan data transaksi fisik kasir.
  - **Deprekasi Google Drive**: Google Drive REST API v3 ditandai sebagai *deprecated / unused* untuk alur transaksi aktif, namun dipertahankan penuh sebagai opsi cadangan manual, mitigasi bencana, serta portabilitas data pemilik tanpa langganan berbayar.
  - **Safe Snapshot Enforcement**: Pemulihan data baik dari Google Drive maupun file JSON mewajibkan snapshot pengaman otomatis sebelum menimpa data aktif. Jika pembuatan snapshot pengaman gagal, seluruh alur restore otomatis dibatalkan.
- **Alasan**: Memastikan warung/toko tetap dapat beroperasi tanpa jeda saat sinyal internet lambat atau mati, data tersinkron antar-perangkat saat online, dengan biaya operasional tetap Rp0.

### DR-012: Skema Multi-Tabel Domain Supabase & Autentikasi Pemilik Tunggal via Supabase Auth (SUPERSEDED by DR-017)
- **Status**: SUPERSEDED. Migrasi Supabase dan Supabase Auth bukan bagian dari arsitektur aktif.
- **Isi Keputusan**:
  - **Skema Database Relasional**: Disiapkan migrasi SQL `migrations/001_create_toko_documents.sql` (tabel dokumen agregat `toko_documents` dan `toko_backups`) dan `migrations/002_create_domain_tables.sql` (tabel domain relasional: `products`, `stock_movements`, `purchases`, `sales`, `expenses`, `deposits`, `periods`, `sync_events`, `backup_registry`).
  - **Row Level Security (RLS)**: Diaktifkan pada seluruh tabel dengan kebijakan granular yang mengizinkan akses penuh bagi pemilik tunggal (`adizseptian@gmail.com`) baik via Supabase Auth OTP (authenticated `auth.uid()`) maupun sesi publik anon key.
  - **Autentikasi Pemilik**: Menggunakan Supabase Auth Magic Link (bebas sandi) ke email pemilik resmi `adizseptian@gmail.com`.
- **Alasan**: Memberikan fleksibilitas query relasional SQL untuk analisis laporan masa depan sembari menjaga integritas skema dan keamanan akses berbasis baris (RLS).

### DR-013: Otorisasi & Persetujuan Resmi Eksekusi Migrasi Database Cloud (MIGRATION 001 & 002) (SUPERSEDED by DR-017)
- **Status**: SUPERSEDED. Persetujuan migrasi historis ini tidak mengizinkan perubahan pada database Neon aktif dan tidak menjadi otorisasi untuk eksekusi ulang.
- **Isi Keputusan**:
  - Seluruh berkas migrasi database Supabase (`migrations/001_create_toko_documents.sql` dan `migrations/002_create_domain_tables.sql`) telah lolos audit keamanan (0 secret, RLS aktif, zero destructive drop, idempotent `CREATE TABLE IF NOT EXISTS`) dan disahkan statusnya dari `PENDING_USER_APPROVAL` menjadi `APPROVED_BY_OWNER`.
  - Prosedur eksekusi DDL difasilitasi dengan tombol *one-click copy* di UI modal Supabase toko untuk pengeksekusian di Supabase SQL Editor proyek `dvznpniodskujfbdznnv.supabase.co`.
- **Alasan**: Kepatuhan terhadap Prosedur Migrasi Terkontrol (Phase 04) yang melarang perubahan struktur database tanpa otorisasi tertulis eksplisit dari pemilik sistem.

### DR-014: Integrasi Mesin Hitung Finansial Tunggal via engineBridge (LOCKED)
- **Status**: LOCKED (Mengatasi temuan UI/UX audit 2 November 2026).
- **Isi Keputusan**:
  - Seluruh perhitungan finansial toko (modal rata-rata bergerak, dua kolam modal known vs unknown, rentang kepastian PASTI/PERLU_DIPERIKSA/BELUM_DIKETAHUI, dan estimasi uang kas siap setor) wajib diproses melalui pure function `calculate()` di `packages/core/src/engine/v1/calculate.ts`.
  - Dilarang membuat logika perhitungan keuangan ad-hoc atau angka statis terpisah di komponen UI. Modul `packages/core/src/engine/v1/engineBridge.ts` menjadi satu-satunya adaptor penerjemah payload dokumen menjadi kejadian domain.
- **Alasan**: Menegakkan prinsip inti PRD "Satu engine untuk semua" dan memastikan angka uang dihitung dari kejadian nyata toko.

### DR-015: Perhitungan Penjualan Riil Cek Sisa Stok (PARTIALLY SUPERSEDED by DR-020)
- **Status**: Aturan penjualan dari cek stok dan larangan penjualan negatif tetap berlaku. Pola Undo dengan rollback payload tidak lagi menjadi perilaku transaksi tersimpan.
- **Isi Keputusan Aktif**:
  - Penjualan diturunkan dari selisih fisik cek stok yang sah: `terjual = stok_tersedia - sisa_fisik`.
  - Jika `sisa_fisik < stok_tersedia`, engine menghitung penjualan dan modal barang terjual.
  - Jika `sisa_fisik > stok_tersedia`, sistem tidak membuat penjualan negatif; anomali tetap perlu diperiksa.
  - Setelah event tersimpan, perubahan harus mengikuti koreksi/void append-only yang terhubung; jangan mengembalikan snapshot payload seolah event asal tidak pernah terjadi.
- **Alasan perubahan Undo**: Menjaga event history immutable dan mencegah satu perangkat menghapus jejak commit yang sudah tercatat di ledger.

### DR-016: Struktur Laporan Keuangan Berjenjang Multi-Lapisan (LOCKED)
- **Status**: LOCKED.
- **Isi Keputusan**:
  - Laporan keuangan dipisahkan secara tegas menjadi 3 lapisan:
    1. *Laba Rugi Operasional*: Penjualan Kotor − Modal Barang Terjual (HPP) = Laba Kotor; Laba Kotor − Biaya Operasional = Laba Bersih Toko.
    2. *Arus Kasir & Setoran*: Kas Masuk Penjualan − Pengeluaran Kasir = Kas Siap Setor vs Setoran Diterima = Selisih Setoran.
    3. *Nilai Persediaan*: Total unit fisik (pcs) dan modal persediaan.
  - Menghapus formula rancu lama (*Arus kas = setoran - biaya - belanja*).
- **Alasan**: Mencegah pencampuran antara laba toko, arus kas, dan barang fisik.

---

### DR-017: Arsitektur Produksi — Neon dan Cloudflare Worker (SUPERSEDED by DR-019)
- **Status**: SUPERSEDED. Keputusan ini adalah catatan historis, bukan arsitektur aktif.
- **Isi Keputusan Historis**:
  - Neon PostgreSQL ditetapkan sebagai satu-satunya sumber data transaksi.
  - Cloudflare Worker `toko-sakala` sebelumnya menjadi gateway database.
  - Browser tidak boleh memegang kredensial database; tidak ada IndexedDB ledger atau offline write queue.
- **Alasan historis**: Menjaga satu sumber data dan mencegah konflik sinkronisasi.
- **Pengganti aktif**: DR-019 menetapkan Node.js API pada Google Cloud Run sebagai gateway database. Neon tetap menjadi satu-satunya database transaksi.

### DR-019: Arsitektur Produksi — Tanpa Worker. Tetap Neon. (ACTIVE TARGET)
- **Status**: ACTIVE TARGET untuk konsolidasi repository dan pengembangan berikutnya. Menggantikan DR-017 pada batas runtime dan hosting; tidak mengubah Neon sebagai sumber data.
- **Isi Keputusan**:
  - **Development & testing** menggunakan Google AI Studio Build Mode sebagai pusat pengembangan UI, kode, preview, dan testing. GitHub tetap menjadi source of truth.
  - **Hosting aplikasi dan backend** menggunakan Google Cloud Run Starter Tier apabila akun Google memenuhi syarat dan kuota/layanan yang dibutuhkan tersedia.
  - **Frontend** adalah React + TypeScript + Vite, mobile-first, responsive, dan PWA.
  - **Backend** adalah Node.js + TypeScript untuk API, sesi pemilik, autentikasi/otorisasi, validasi, keamanan, idempotensi dan error handling.
  - **Business logic engine** berada di `packages/core`: stok, known/unknown modal, Moving Average, setoran, period close, correction, certainty dan reports.
  - **Database access layer** menggunakan SQL, Neon serverless driver, connection pooling dan transaksi/fungsi PostgreSQL atomik.
  - **Neon PostgreSQL Free tetap menjadi satu-satunya database transaksi dan histori**. Browser tidak boleh terhubung langsung ke Neon atau menyimpan ledger alternatif.
  - **Cloudflare Worker/Wrangler tidak digunakan** sebagai runtime, gateway, deployment target, atau jalur akses database.
  - PWA service worker hanya boleh menyimpan shell/aset statis. Semua `/api/*` network-only.
  - `NEON_DATABASE_URL` dan `TOKO_OWNER_API_KEY` hanya tersedia di server runtime/Secret Manager; tidak boleh muncul dalam bundle frontend atau variabel `VITE_*`.
  - Repository menggunakan GitHub Free dengan `main` sebagai single source of truth; fitur dikembangkan melalui branch dan pull request dengan quality gate.
- **Batas biaya dan eligibility**: Google Cloud Starter Tier bukan jaminan bahwa semua akun memiliki akses. Kelayakan, service list, kuota, region dan ketentuan Google harus diverifikasi sebelum deploy. Neon memiliki kuota/ketentuan tersendiri.
- **Alasan**: Menyatukan frontend dan API pada satu layanan Node.js yang dikelola, menghilangkan satu lapisan Worker, mempertahankan satu sumber data Neon, dan menjaga kredensial tetap server-side.

### DR-020: Koreksi Append-only dan Pemulihan Hasil Commit (LOCKED)
- **Status**: LOCKED untuk alur transaksi online pada target arsitektur DR-019.
- **Isi Keputusan**:
  - Event transaksi yang telah tersimpan tidak boleh dihapus atau di-rollback dengan mengganti payload sebelumnya.
  - Koreksi baru wajib membawa `sourceEventId` dan `sourceSeq`, serta menautkan `supersedes_event_id` ke event asal aktif yang tepat.
  - Validasi harus memastikan source event ada, jenis/target cocok, urutan sama, dan referensi tidak menunjuk event sumber yang sudah digantikan.
  - Koreksi pada rentang tanggal lampau yang belum ditutup tidak membutuhkan `closedPeriodId`.
  - Koreksi terhadap event yang masuk snapshot tertutup harus menyebut ID snapshot yang benar; snapshot historis tetap immutable.
  - Jika respons commit ambigu, aplikasi membaca ulang ledger otoritatif dan mengklasifikasikan hasil. Tidak ada retry otomatis untuk batch parsial/konflik; pencatatan dikunci sampai data konsisten dimuat ulang.
  - Diagnostik transaksi hanya boleh menyimpan metadata operasional aman di memori sesi, bukan payload transaksi, event ID, credential atau token.
- **Alasan**: Menjamin koreksi bisa diaudit hingga event asal, mencegah data hilang karena retry/rollback, dan menjaga laporan periode tertutup.

### DR-018: Lingkup Pembayaran — Tunai Saja (LOCKED)
- **Status**: LOCKED. Non-tunai tidak termasuk dalam ruang lingkup produk saat ini.
- **Isi Keputusan**:
  - Seluruh transaksi penjualan dan rekonsiliasi setoran memakai alur tunai.
  - Tidak ada metode pembayaran non-tunai, field non-tunai, event non-tunai, total non-tunai, atau rumus pengurang penjualan tunai.
  - Formula setoran menggunakan angka penjualan, diskon, pemasukan lain, dan pengeluaran yang bersumber dari laci sesuai engine tunggal.
- **Alasan**: Menjaga UI, model data, dan perhitungan sesuai proses operasional toko yang telah diputuskan.

## PENDING / NOT FINAL — reconcile before full implementation

1. PRD v1.1, APPFLOW revision 3, TRD v3 and BUILD_ORDER must become a single approved source of truth.
2. Exact §22 policy decisions (date-only normalization, period boundary, miscount correction, future date tolerance, cancellation semantics) need explicit golden fixtures.
3. Database migration rules for multi-device sync (jika di masa depan pemilik memutuskan beralih dari single-device ke multi-device).

---

## STATUS LINGKUNGAN PENGUJIAN & VERIFIKASI (VERIFICATION STATUS)

- Verifikasi historis pada bagian ini berasal dari baseline starter lama; hasilnya tidak membuktikan konsolidasi Cloud Run saat ini.
- Quality gate konsolidasi wajib dicatat pada PR/CI branch terbaru, bukan diwarisi dari angka tes starter lama.
- Typecheck, lint, test, build, contrast dan Playwright pada workspace baru berstatus NOT VERIFIED sampai CI branch konsolidasi selesai.
- Playwright tersedia; jalankan terhadap Node/Vite lokal dan, secara terpisah, terhadap Cloud Run test service sebelum cutover.

## Change policy

Any change to a locked business rule must:
1. identify the source rule being changed;
2. explain the impact on inventory, profit, cash, deposit and history;
3. update PRD/APPFLOW/TRD/engine fixtures consistently;
4. include tests for the new and old edge cases;
5. be approved before merging.

