# TOKO SAKALA — Web Mobile-First
Active architecture: React + Vite + TypeScript, Cloudflare Workers, Neon PostgreSQL.

## Run locally
```bash
npm install
npm run dev
```

## Run Worker with built frontend
```bash
cp .dev.vars.example .dev.vars
# Set NEON_DATABASE_URL in .dev.vars (local only).
npm run build
npm run dev:worker
```

For deployment:
```bash
npx wrangler secret put NEON_DATABASE_URL
npm run deploy:worker
```
Never put database credentials in VITE_* variables, browser code, or Git.

## API status
GET /api/health is Worker liveness. GET /api/ready checks Neon connectivity. Business transaction routes are not enabled. The UI explicitly blocks transaction saves rather than falsely claiming local or cloud persistence. IndexedDB remains only for legacy data compatibility/export.

See docs/CLOUDFLARE_NEON_ARCHITECTURE.md and docs/DECISION_REGISTER_CLOUDFLARE_NEON.md.

## Business rules
Moving Average remains the cost method. Unknown modal remains unknown, not zero. Stock discrepancy is not automatically sales. Purchases are inventory. Profit, money received, shop cash, and physical deposits remain separate. Closed periods and snapshots are immutable; corrections are linked records. The pure calculation engine remains the single source of truth.
