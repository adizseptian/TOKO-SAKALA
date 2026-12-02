# TOKO SAKALA — Cloudflare Workers + Neon

**Status: arsitektur produksi aktif.** Aplikasi adalah web app mobile-first yang berjalan online.

## Batas arsitektur

```
Browser (React + Vite + TypeScript)
        │ same-origin /api/*
        ▼
Cloudflare Worker: toko-sakala
        │ server-side NEON_DATABASE_URL
        ▼
Neon PostgreSQL — schema toko_sakala
```

- Neon PostgreSQL adalah satu-satunya sumber data transaksi dan state utama.
- Cloudflare Worker adalah satu-satunya gateway database.
- Browser tidak boleh terhubung langsung ke Neon atau menerima kredensial database.
- Tidak ada IndexedDB transaction database, local write queue, atau Supabase sync pada alur transaksi aktif.
- Aplikasi mendukung pembayaran tunai saja.

## Worker routes

| Method | Route | Access / behavior |
|---|---|---|
| GET | `/api/health` | Public liveness |
| GET | `/api/ready` | Public dependency/schema readiness |
| GET | `/api/auth/session` | Checks owner session |
| POST | `/api/auth/session` | Validates owner key and sets secure HttpOnly session cookie |
| DELETE | `/api/auth/session` | Clears owner session |
| GET | `/api/v1/events` | Owner session required; reads ordered ledger events |
| POST | `/api/v1/events` | Owner session required; appends one validated event |
| POST | `/api/v1/events/batch` | Owner session required; atomic batch append with expected sequence |

Transaction routes validate payloads, use idempotency keys, and rely on database append functions for append-only persistence and sequence conflict protection. The browser reloads the authoritative ledger after a confirmed write.

## Secrets

- `NEON_DATABASE_URL`: Cloudflare Worker secret only.
- `TOKO_OWNER_API_KEY`: Cloudflare Worker secret only.
- Never place either secret in `VITE_*`, frontend source, build output, or Git.
- Do not request or paste owner credentials into chat.

## Local development

```bash
bun install
cp .dev.vars.example .dev.vars
# Populate local-only values in .dev.vars.
bun run build
bun run dev:worker
```

## Verification and safety

- Unit, build, secret-scan, contrast, and browser smoke tests run in GitHub Actions.
- Authenticated Worker/Neon integration tests must use a dedicated test branch/environment.
- Production transaction data is never a test fixture.
- No destructive QA or cleanup is run against production.
- Successful UI state is shown only after a server-confirmed write.

## Preserved business rules

Moving Average; unknown cost is not zero; stock discrepancy is not automatically a sale; purchases are inventory; profit, cash received, shop cash and physical deposits remain distinct; closed periods are immutable; corrections are appended and linked; one financial engine is authoritative.
