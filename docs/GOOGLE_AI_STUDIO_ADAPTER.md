# Google AI Studio Build Mode — TOKO SAKALA

Google AI Studio Build Mode menjadi workspace pengembangan UI, kode, preview, dan testing. GitHub tetap source of truth untuk source code dan riwayat perubahan.

## Workspace rules

1. Import repository `adizseptian/TOKO-SAKALA` dari GitHub.
2. Kerjakan fitur di branch terpisah; jangan mengembangkan salinan yang tidak disinkronkan.
3. Push perubahan dan buat pull request ke `main`.
4. Jalankan quality gate penuh sebelum merge.
5. Gunakan Neon test branch untuk pengembangan dan test; jangan hubungkan preview ke database produksi.

## Project structure

- `apps/web`: React + TypeScript + Vite, mobile-first PWA.
- `apps/server`: Node.js + TypeScript API, owner session, auth, validation and security.
- `packages/core`: domain, Moving Average, stock, cash, deposit, period, correction and report engine.
- `db/neon/migrations`: versioned PostgreSQL migrations.

## Runtime and data boundary

Production target is Google Cloud Run Starter Tier when the account is eligible. Node API and React assets are served from one origin. Neon PostgreSQL remains the only transaction database.

AI Studio may generate or edit code, but it is not the production transaction server or database. No Neon URL, owner key or other secret may be pasted into prompts, source files or frontend environment variables. Use only server-side secret injection for local/test environments and Cloud Run.

AI/OCR remains advisory and OFF by default. AI can propose draft input but never commits a transaction or replaces the deterministic engine.
