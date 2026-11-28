# TOKO SAKALA — Cloudflare Workers + Neon
Active platform: online mobile-first web application. React + Vite + TypeScript frontend; Cloudflare Workers API; Neon PostgreSQL central database.
Browser requests same-origin /api/* only. Browser must never connect directly to Neon. NEON_DATABASE_URL is a server-side Cloudflare Worker secret, never a VITE_* variable, source file, client bundle, or Git value.

## Worker routes
- GET /api/health: liveness.
- GET /api/ready: Neon SELECT 1 readiness check.
- Other /api/* routes return 404 until secure domain commands are implemented.

## Current persistence boundary
The UI save handler is deliberately blocked and reports that Neon transaction persistence is not ready. Existing IndexedDB support is retained only for legacy data import/export compatibility, not as the online system of record.

## Before enabling business transactions
Implement owner access protection, least-privilege Neon role, atomic command transactions, idempotency, optimistic concurrency, event validation, period-close snapshots, linked corrections, and tested backup/restore.

## Preserved business rules
Moving Average; unknown cost is not zero; stock difference is not automatically sales; purchases are inventory; profit, cash received, shop cash and physical deposits remain distinct; closed periods and snapshots are immutable; corrections are linked append-only records; pure domain calculation remains authoritative.
