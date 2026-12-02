# TOKO SAKALA — Web Mobile-First

**Arsitektur aktif:** React + Vite + TypeScript → Cloudflare Worker → Neon PostgreSQL.

TOKO SAKALA adalah aplikasi web mobile-first yang beroperasi online. Pembayaran yang didukung saat ini hanya **tunai**.

## Prinsip penyimpanan

- Neon PostgreSQL adalah satu-satunya sumber data transaksi.
- Cloudflare Worker `toko-sakala` adalah satu-satunya pintu akses database.
- Browser hanya berkomunikasi dengan API same-origin `/api/*`.
- Browser tidak menyimpan ledger transaksi alternatif, IndexedDB transaction store, atau offline write queue.
- `NEON_DATABASE_URL` dan `TOKO_OWNER_API_KEY` hanya boleh menjadi secret Worker. Jangan gunakan variabel `VITE_*`, source code, atau Git untuk menyimpan kredensial.

## Jalankan lokal

```bash
bun install
bun run dev
```

Untuk menjalankan Worker bersama frontend hasil build:

```bash
cp .dev.vars.example .dev.vars
# Isi secret lokal di .dev.vars; jangan commit file ini.
bun run build
bun run dev:worker
```

## API Worker

| Method | Route | Fungsi |
|---|---|---|
| GET | `/api/health` | Liveness Worker |
| GET | `/api/ready` | Memeriksa koneksi Neon dan kesiapan schema/store |
| GET | `/api/auth/session` | Memeriksa sesi pemilik |
| POST | `/api/auth/session` | Membuat sesi pemilik dari kunci akses |
| DELETE | `/api/auth/session` | Mengakhiri sesi pemilik |
| GET | `/api/v1/events` | Membaca event ledger setelah sesi pemilik tervalidasi |
| POST | `/api/v1/events` | Menambahkan satu event dengan validasi dan idempotensi |
| POST | `/api/v1/events/batch` | Menambahkan batch event secara atomik dengan sequence check |

Cookie sesi pemilik menggunakan `HttpOnly; Secure; SameSite=Strict`. Semua perubahan transaksi memerlukan sesi pemilik, validasi Worker, dan konfirmasi hasil server. UI memuat ulang event stream otoritatif setelah penyimpanan berhasil.

## Pemeriksaan kualitas

```bash
bun run scan:secrets
bun run test
bun run build
bun run check:contrast
bun run test:e2e
```

`bun run test:e2e` membutuhkan Chromium Playwright. Integrasi Worker/Neon harus diuji menggunakan environment dan branch database khusus; jangan memakai database produksi sebagai fixture atau target uji destruktif.

## Aturan bisnis utama

- Perhitungan keuangan menggunakan engine tunggal.
- Penjualan berasal dari rekonsiliasi stok yang sah; selisih stok tidak otomatis menjadi penjualan.
- Modal yang tidak diketahui tetap tidak diketahui, bukan nol.
- Penjualan, uang diterima, kas toko, dan setoran karyawan adalah konsep terpisah.
- Periode tertutup bersifat immutable; koreksi berikutnya dicatat sebagai event baru yang terhubung.
- Pembayaran hanya tunai; tidak ada alur non-tunai dalam lingkup saat ini.

Lihat `docs/GATE_STATUS_G3_G5.md`, `docs/DECISION_REGISTER.md`, dan `docs/CLOUDFLARE_NEON_ARCHITECTURE.md` untuk status serta keputusan teknis.
