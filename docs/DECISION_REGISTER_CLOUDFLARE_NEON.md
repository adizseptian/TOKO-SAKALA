# Decision Register Addendum — Cloudflare + Neon
## DR-017 — Platform
TOKO SAKALA is an online web application with a mobile-first interface. This supersedes the earlier native Android direction.
## DR-018 — Hosting and database
Cloudflare Workers serves web assets and backend API. Neon PostgreSQL is the central database. Browser communicates only with the same-origin Worker API. NEON_DATABASE_URL remains a server-side secret.
## DR-019 — Supabase retirement
Supabase runtime client, Auth, storage adapter, SyncEngine, package dependency, provider-specific SQL migrations, configuration UI, and provider-specific tests are retired from the active branch.
## DR-020 — Data access gate
Only health and readiness endpoints are enabled initially. Business CRUD remains disabled until owner access protection, restricted database role, atomic commands, idempotency, concurrency protection, period snapshots, correction flow, and backup/restore are implemented and verified.
## Preserved domain rules
Moving Average; unknown cost is not zero; stock difference is not automatically a sale; purchases are inventory; profit, cash received, shop cash and physical deposits remain separate; closed periods are immutable; corrections are appended and linked; pure domain calculation remains authoritative.
