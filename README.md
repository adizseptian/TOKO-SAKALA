# TOKO SAKALA

**Arsitektur aktif: Tanpa Worker. Tetap Neon.**

TOKO SAKALA adalah aplikasi pencatatan toko mobile-first untuk pemilik toko. Aplikasi berjalan online, mendukung transaksi tunai, menjaga histori sebagai event append-only, dan menggunakan satu engine keuangan yang sama untuk preview, penyimpanan, dashboard, serta laporan.

## Stack resmi

| Lapisan | Teknologi | Tanggung jawab |
|---|---|---|
| Development & testing | Google AI Studio Build Mode | Workspace pengembangan UI, kode, dan pengujian; impor dari GitHub |
| Hosting aplikasi & backend | Google Cloud Run — Starter Tier | Menjalankan frontend dan API Node.js dalam satu layanan/origin |
| Frontend | React + TypeScript + Vite | UI/UX mobile-first, PWA, form, preview, dashboard, laporan |
| Backend | Node.js + TypeScript | API, sesi pemilik, autentikasi, validasi, otorisasi, keamanan, error mapping |
| Business logic | `packages/core` | Stok, modal, Moving Average, certainty, setoran, penutupan periode, koreksi, laporan |
| Database access | SQL + Neon serverless driver | Koneksi berpool, query PostgreSQL, pemanggilan fungsi transaksi atomik |
| Database utama | Neon PostgreSQL Free | Satu-satunya sumber data transaksi, event ledger, snapshot, dan histori |
| Source control | GitHub Free | Repository, branch, pull request, review, dan CI |

Cloud Run Starter Tier adalah target hosting tanpa biaya untuk akun Google yang memenuhi syarat. Ketersediaan, kuota, region, dan layanan yang diizinkan mengikuti kelayakan akun serta ketentuan Google; jangan menganggap akses Starter Tier otomatis tersedia untuk semua akun. Neon adalah layanan terpisah dan tetap tunduk pada kuota serta ketentuan paket Neon. Lihat [Google Cloud Starter Tier](https://docs.cloud.google.com/docs/starter-tier).

## Prinsip arsitektur

- **Neon PostgreSQL adalah satu-satunya sumber kebenaran data transaksi.**
- **Tidak ada Cloudflare Worker.** Browser memanggil same-origin `/api/*` yang dilayani backend Node.js pada Cloud Run.
- Browser tidak memiliki `NEON_DATABASE_URL`, password database, atau secret backend.
- Tidak ada IndexedDB sebagai database transaksi, offline write queue, atau duplikasi ledger browser.
- PWA service worker hanya menyimpan shell/aset statis. Semua `/api/*` network-only dan tidak boleh masuk Cache Storage.
- Backend memvalidasi payload, mengelola sesi pemilik, memanggil fungsi PostgreSQL atomik, lalu aplikasi membaca ulang ledger otoritatif.
- Event transaksi append-only. Koreksi harus menunjuk event asal yang tepat; snapshot periode tertutup tidak ditimpa.
- Rumus finansial berada di `packages/core`, bukan ditulis ulang di komponen UI.

## Struktur repository

```text
apps/
  web/                 React + Vite + TypeScript + PWA
  server/              Node.js HTTP API untuk Cloud Run
packages/
  core/                Domain, schema, engine, proyeksi ledger
db/
  neon/
    migrations/        Migrasi PostgreSQL berurutan
scripts/               Pemeriksaan, audit, dan QA
tests/                 Unit, domain, engine, API, dan browser
docs/                  Arsitektur, keputusan, spesifikasi, runbook
```

## Jalankan secara lokal

Persyaratan: Node.js 22.12+ dan Bun 1.3.5 (sesuai lockfile repository).

```bash
bun install
cp .env.example .env
# Isi NEON_DATABASE_URL dan TOKO_OWNER_API_KEY untuk Neon test branch saja.
bun run dev
```

Vite menyediakan frontend pada `http://127.0.0.1:3000` dan meneruskan `/api/*` ke backend Node.js pada `http://127.0.0.1:8080`. Jangan memakai koneksi database produksi untuk pengembangan atau pengujian.

## Build dan pemeriksaan

```bash
bun run typecheck
bun run lint
bun run test
bun run build
bun run check:contrast
bun run test:e2e
bun run scan:secrets
```

Untuk pemeriksaan gabungan:

```bash
bun run check
```

Playwright membutuhkan Chromium. Pengujian API/database integrasi wajib diarahkan ke Neon test branch yang terisolasi; data produksi bukan fixture dan bukan target pengujian destruktif.

## Backend API

| Method | Route | Fungsi |
|---|---|---|
| GET | `/api/health` | Liveness backend Node.js |
| GET | `/api/ready` | Memeriksa koneksi Neon, schema, dan store |
| GET | `/api/auth/session` | Memeriksa sesi pemilik |
| POST | `/api/auth/session` | Memverifikasi kunci pemilik dan membuat cookie sesi |
| DELETE | `/api/auth/session` | Mengakhiri sesi pemilik |
| GET | `/api/v1/events` | Membaca event ledger terurut |
| POST | `/api/v1/events` | Menambahkan satu event |
| POST | `/api/v1/events/batch` | Menambahkan batch event secara atomik |

Sesi memakai cookie `HttpOnly; Secure; SameSite=Strict`. `NEON_DATABASE_URL` dan `TOKO_OWNER_API_KEY` hanya untuk proses backend; saat deploy gunakan referensi Secret Manager Cloud Run, bukan variabel `VITE_*`, source code, atau Git.

## Deploy Cloud Run

Build image dari `Dockerfile` lalu deploy ke Cloud Run. Cloud Run menyediakan variabel `PORT`; server Node.js harus bind ke `0.0.0.0:$PORT`. Set secret server-only melalui Secret Manager dan konfigurasi service environment. Jangan commit file `.env` atau connection string.

Deploy Cloud Run belum dilakukan oleh konsolidasi repository ini. Sebelum rilis, verifikasi project/account eligibility, service quotas, region, Secret Manager bindings, Cloud Run ingress, health/readiness, autentikasi, dan end-to-end read/write terhadap Neon test branch.

## Aturan bisnis inti

- Moving Average hanya menghitung stok yang modalnya diketahui; unknown-cost pool tidak boleh dipalsukan menjadi nol.
- Penjualan diturunkan dari cek stok yang sah; selisih stok tidak otomatis menjadi penjualan.
- Penjualan, uang diterima, kas toko, dan setoran merupakan besaran berbeda.
- Kekurangan setoran lama tetap terbawa ke kewajiban berikutnya.
- Periode yang telah berakhir tetapi belum ditutup dapat dikoreksi tanpa ID snapshot fiktif.
- Koreksi event harus mengarah ke event sumber yang tepat melalui relasi ledger.
- Snapshot periode tertutup immutable; koreksi setelah penutupan mengikuti aturan pembalikan dan pencatatan baru yang terhubung.

Lihat `docs/ARCHITECTURE_CLOUD_RUN_NEON.md`, `docs/DECISION_REGISTER.md`, dan `docs/UX_GATE.md`.
