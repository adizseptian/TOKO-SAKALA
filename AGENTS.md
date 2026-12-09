# Coding Agent Rules — TOKO SAKALA

Before changing code, read:
- `README.md`
- `docs/ARCHITECTURE_CLOUD_RUN_NEON.md`
- `docs/DECISION_REGISTER.md`
- `docs/UX_GATE.md`
- `docs/specs/01_PRD.md`
- `docs/specs/05_APPFLOW.md`
- `docs/specs/13_BACKEND_SCHEMA.md`

## Architecture invariants

- Active stack: React + TypeScript + Vite + PWA, Node.js + TypeScript API, Google Cloud Run target, Neon PostgreSQL as the only transaction database.
- No Cloudflare Worker, Wrangler, Supabase transaction store, IndexedDB ledger, browser database or offline write queue.
- Browser code calls same-origin `/api/*`; it must never connect directly to Neon.
- `NEON_DATABASE_URL` and `TOKO_OWNER_API_KEY` are server-only secrets. Never place them in `VITE_*`, source files, docs, logs, prompts or frontend bundles.
- All database access stays in `apps/server`. Business rules stay in `packages/core`. UI components do not implement parallel financial formulas.
- PWA service worker may cache static shell/assets only. All API/auth/ledger responses are network-only.
- Neon event history is append-only. A correction must link the exact source event and source sequence. Closed period snapshots are immutable.
- All tests and migrations use a dedicated Neon test branch, never production fixtures or destructive production queries.

## Product rules

- Preserve TOKO MODE visual language and mobile-first usability.
- Indonesian labels are concise and beginner-friendly.
- Blank, zero, unknown, incomplete, preview and confirmed values are distinct.
- Keep physical units separate. Never add unlike units into one total.
- Moving Average values known-cost stock only. Unknown modal remains unknown, never fake zero.
- Sales, received money, cash available and expected employee handover are separate concepts.
- Deposit deficits carry forward; do not silently forgive previous shortages.
- AI/OCR remain advisory and OFF by default. No model may commit transactions or replace the deterministic engine.
- Do not add deletion/rollback shortcuts to the immutable ledger. Use linked corrections or approved void events.

## Verification

For every code change, run the narrow test first, then:
- `bun run typecheck`
- `bun run lint`
- `bun run test`
- `bun run build`
- `bun run check:contrast`
- `bun run scan:secrets`
- `bun run test:e2e` when browser or transaction flows are affected

Report the actual results. Never claim PASS if the check did not run. For visual changes, test 320, 360, 390, 430, 768, 1024 and 1440 CSS px, overflow, touch targets, focus, keyboard, large Rupiah values, long Indonesian labels and reduced motion.

## Skill Pipeline & Routing (`docs/skills/`)

Consult `docs/skills/SKILL_PIPELINE.md` and follow automatic routing for `ibelick-skills` (`docs/skills/ibelick-skills/<nama-skill>/SKILL.md`):

- **UI/UX initial gate (`ui-skills-root`)**: Start any UI/UX task with `docs/skills/ibelick-skills/ui-skills-root/SKILL.md` to select the smallest relevant UI skill set.
- **Pre-overhaul layout & components (`baseline-ui`, `improve-ui`)**: Run `docs/skills/ibelick-skills/baseline-ui/SKILL.md` and `docs/skills/ibelick-skills/improve-ui/SKILL.md` before layout overhauls or creating new components.
- **Pre-completion quality audit (`fixing-accessibility`, `fixing-motion-performance`)**: Run `docs/skills/ibelick-skills/fixing-accessibility/SKILL.md` and `docs/skills/ibelick-skills/fixing-motion-performance/SKILL.md` during quality audit before finishing a task.
- **Controlled `DESIGN.md` alignment (`create-design-md`)**: Use `docs/skills/ibelick-skills/create-design-md/SKILL.md` only to align token documentation with the existing `DESIGN.md`; never override `sakala-shop-rules`, `anti-slop`, or strict prohibitions on `backdrop-blur`, IndexedDB, and barcode scanning.
- **Receipt OCR & Nota Belanja (`sakala-receipt-ocr`)**: Follow `docs/skills/sakala-receipt-ocr/SKILL.md` whenever touching **Belanja**, **Produk Baru**, **Stok Masuk**, or **OCR Nota** flows — covering WebP Process & Discard compression + Vertical Tiling (`cleanupReceiptDraft`), `/api/receipt-ocr` multi-model Gemini + Groq + client `.xlsx/.pdf/.docx`/`Tesseract.js`/text fallback, OCR character matrix, Indonesian wholesale dictionary, 6-category & 7-packaging mappings, and Belanja / Tambah Produk Baru review flows.
- **Complete `ibelick-skills` registry (`docs/skills/ibelick-skills/*/SKILL.md`)**: `ui-skills-root`, `baseline-ui`, `improve-ui`, `extract-taste`, `create-design-md`, `create-canvas`, `component-canvas`, `fixing-accessibility`, `fixing-motion-performance`, `fixing-metadata`, `device-frames`, `photographing-software`, `filming-software`, and `session-reels`.

