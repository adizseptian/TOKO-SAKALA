# TOKO SAKALA — Isolated Development and Test Environment

## Active target

- Development: Google AI Studio Build Mode and local Node/Vite.
- Hosting target: Google Cloud Run Starter Tier, subject to account eligibility.
- Backend: Node.js + TypeScript in `apps/server`.
- Database: Neon PostgreSQL; tests use a dedicated Neon branch.
- Preview tests run against the Node.js API and a dedicated Neon branch.

## Server-only test variables

Set in ignored local `.env` or approved secret injection:

- `NEON_DATABASE_URL`: dedicated Neon test branch only.
- `TOKO_OWNER_API_KEY`: unique test owner key.

Never commit secret values or expose them as `VITE_*`. Do not use production credentials for local tests.

## Local run

```bash
bun install
cp .env.example .env
# Add test-only values to .env.
bun run dev
```

Vite runs at `127.0.0.1:3000` and proxies same-origin `/api/*` to Node at `127.0.0.1:8080`.

## Required API and database tests

1. Health endpoint returns HTTP 200.
2. Readiness is successful only when Neon schema and store are ready.
3. Owner session works; cookie is HttpOnly, Secure and SameSite Strict.
4. An event can be appended and read back from the test branch.
5. Idempotent retry does not create duplicate events.
6. Stale expected sequence returns a conflict.
7. Correction references exact source event ID and sequence.
8. Past-but-unclosed correction can omit closed snapshot ID.
9. A correction within a closed snapshot must reference that exact snapshot.
10. Period snapshots and event history are immutable.
11. Browser does not cache `/api/*`; requests always go to Node API.

All negative or destructive tests use a disposable Neon test branch only. Production data is never a fixture.
