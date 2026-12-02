# 03 — Architecture TOKO SAKALA

**Status:** Target architecture of the consolidated repository — Tanpa Worker. Tetap Neon.

## 1. Runtime diagram

```text
Google AI Studio Build Mode — development / preview / test
                  │ GitHub import
                  ▼
GitHub Free — main is the single source of truth
                  │ container build
                  ▼
Google Cloud Run Starter Tier — one service / same origin
  ├── React + TypeScript + Vite + PWA (apps/web)
  └── Node.js + TypeScript API (apps/server)
        ├── owner session / authentication / authorization
        ├── schema validation and request security
        ├── business engine (packages/core)
        └── SQL / connection pooling / PostgreSQL transactions
                         │
                         ▼
                 Neon PostgreSQL Free
                 append-only ledger and snapshots
```

Backend API berjalan pada Node.js. Browser tidak pernah memegang database credential dan tidak menyimpan transaksi lokal sebagai sumber data alternatif.

## 2. Layers

1. **Presentation:** React UI, navigation, forms, preview, dashboard and reports.
2. **Domain contract:** event schemas, certainty, source-event references and correction rules.
3. **Business engine:** stock, known/unknown cost pools, Moving Average, cash, deposits, period close, correction and report calculations.
4. **Application/server:** Node API, owner session, authorization, Zod validation, idempotency and optimistic sequence handling.
5. **Database access:** Neon serverless driver, SQL, pooling and atomic PostgreSQL functions.
6. **Database:** Neon as the only durable store of events, receipts, audit history and period snapshots.
7. **Operations:** versioned migrations, secret injection, test branch, backups, restore and CI.

## 3. Read path

`Node API -> Neon event stream -> typed domain events -> packages/core -> view model -> React UI`.

## 4. Write path

`React draft -> schema validation -> preview -> owner confirmation -> Node API validation -> atomic PostgreSQL command -> authoritative ledger read-back -> success state`.

A request being sent is not proof of a saved transaction. Ambiguous writes require authoritative read-back. Partial/conflicting outcomes are never blindly retried.

## 5. Single source of truth

- Neon is the only durable transaction database.
- Event history is append-only; corrections identify exact source events.
- Closed period snapshots are immutable.
- One deterministic engine calculates preview, persistence validation, dashboard and reports.
- The PWA service worker caches static shell/assets only; `/api/*` is network-only.
- No secret, privileged database connection or Neon driver belongs in the frontend.

## 6. Cloud Run runtime

Node listens on `0.0.0.0` and uses the platform-provided `PORT`. `NEON_DATABASE_URL` and `TOKO_OWNER_API_KEY` are server-side secrets. Cloud Run deployment is a separate release operation and is not performed by this repository consolidation.
