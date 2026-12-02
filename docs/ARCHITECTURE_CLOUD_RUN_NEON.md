# Arsitektur Resmi TOKO SAKALA — Tanpa Worker. Tetap Neon.

**Status:** target arsitektur repository konsolidasi. **Database utama:** Neon PostgreSQL Free. **Hosting target:** Google Cloud Run Starter Tier (apabila akun memenuhi syarat). **Workspace development:** Google AI Studio Build Mode.

## Runtime

```text
Google AI Studio Build Mode — develop / preview / test
                 │ GitHub import / branch / PR
                 ▼
GitHub Free — repository TOKO SAKALA, main = source of truth
                 │ container build
                 ▼
Google Cloud Run — single service, same origin
  ├─ React + TypeScript + Vite + PWA (apps/web)
  └─ Node.js + TypeScript API (apps/server)
        ├─ owner session / authentication / authorization
        ├─ Zod validation / request security / safe errors
        ├─ shared business engine (packages/core)
        └─ SQL + Neon driver + PostgreSQL transactions
                 │
                 ▼
Neon PostgreSQL Free — durable event ledger, receipts,
immutable period snapshots, audit/history
```

Tidak ada Cloudflare Worker pada runtime aktif. Browser memanggil same-origin Node API; browser tidak pernah menerima koneksi database.

## Komponen

**Development & testing — Google AI Studio Build Mode.** Workspace utama untuk pengembangan UI, kode, preview, dan test. GitHub tetap source of truth; seluruh perubahan disinkronkan melalui branch/PR.

**Hosting — Google Cloud Run Starter Tier.** Satu layanan mengeksekusi frontend static build dan Node API. Starter Tier merupakan target no-cost untuk akun Google yang eligible; kuota, region, dan daftar layanan yang diizinkan dibatasi. Jangan menganggap semua akun otomatis memiliki akses Starter Tier. Upgrade/billing adalah keputusan terpisah yang harus disetujui.

**Frontend — React + TypeScript + Vite + PWA.** UI mobile-first, responsive, installable. Service worker hanya menyimpan shell dan aset statis; seluruh `/api/*` selalu network-only. Tidak ada IndexedDB sebagai database transaksi, Cache Storage ledger, atau antrean offline.

**Backend — Node.js + TypeScript.** API, sesi pemilik, autentikasi, otorisasi, validasi, ukuran payload, origin checks, idempotency, optimistic sequence, error mapping dan keamanan. Secret backend tidak pernah masuk frontend bundle.

**Business Logic Engine — `packages/core`.** Stok, known/unknown modal, Moving Average, penjualan dari cek stok, kerusakan/pemakaian/selisih, kas, setoran, certainty, penutupan periode, koreksi dan laporan. Satu engine untuk preview, save/read-back, dashboard, dan laporan.

**Database access layer.** SQL, driver Neon serverless, connection pooling, dan fungsi transaksi PostgreSQL atomik. Semua write berasal dari Node backend.

**Database — Neon PostgreSQL Free.** Satu-satunya sumber data transaksi dan histori. Tidak ada database alternatif di browser, Supabase, Google Drive transaction store, atau Worker gateway.

**Source control — GitHub Free.** Repository, branch, pull request, CI dan review. `main` adalah single source of truth.

## Secrets and security

`NEON_DATABASE_URL` dan `TOKO_OWNER_API_KEY` hanya tersedia di runtime server. Pada Cloud Run, gunakan Secret Manager references. Jangan memakai prefiks `VITE_`. Cookie sesi menggunakan `HttpOnly; Secure; SameSite=Strict`. Jangan cache API/auth/ledger pada service worker.

Server bind ke `0.0.0.0` dan menggunakan variabel platform `PORT`. Health/readiness checks: `/api/health` dan `/api/ready`.

## Repository structure

```text
apps/web/                 React frontend + PWA
apps/server/              Node.js API for Cloud Run
packages/core/            Domain schemas and business engine
db/neon/migrations/       PostgreSQL schema/function migrations
docs/                     Architecture, decision register and gates
scripts/                  QA, secret scan and maintenance scripts
tests/                    Domain, engine, API and browser tests
```

## Release process

1. Develop in AI Studio Build Mode against a GitHub feature branch.
2. Run typecheck, lint, tests, build, contrast and Playwright checks.
3. Test SQL migration and API integration on an isolated Neon test branch.
4. Review and merge pull request to `main`.
5. Build and deploy container to a non-production Cloud Run service.
6. Verify health/readiness, owner session, append/read-back, idempotency, period close and correction paths.
7. Complete backup/restore and authenticated responsive/accessibility review before production cutover.

This repository migration does not deploy Cloud Run, change Neon production schema, rotate production secrets, or move live transaction data.
