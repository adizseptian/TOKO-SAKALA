# UX Gate — React + Node.js + Neon

This gate applies to the online mobile-first architecture: React PWA → Node.js API on Cloud Run → Neon PostgreSQL.

## Data integrity

- [ ] No IndexedDB transaction database or hidden offline write queue.
- [ ] When API/Neon is unavailable, financial writes remain disabled; no false success state.
- [ ] After save, reload authoritative ledger events.
- [ ] Ambiguous writes are classified by server read-back; partial/conflicting outcomes never blindly retry.
- [ ] Corrections link to exact source event ID and sequence.
- [ ] Past-but-unclosed dates can be corrected without a fabricated closed snapshot ID.
- [ ] Corrections inside closed snapshots point to the exact snapshot.
- [ ] Closed snapshots remain immutable.
- [ ] Unknown values remain distinct from confirmed zero.
- [ ] Cash-only behavior is consistent.

## Business logic and reporting

- [ ] `packages/core` is the single calculation engine for preview, persistence validation, dashboard and reports.
- [ ] Moving Average values known-modal units only; unknown stock remains separate.
- [ ] Unpaid deposit deficit carries forward.
- [ ] Period summary and cumulative cash values are clearly distinguished.
- [ ] No financial formula is duplicated in UI components.

## Interaction and visual

- [ ] Primary action is clear on each screen.
- [ ] Indonesian wording is concise and everyday.
- [ ] Preview is clearly marked “Belum disimpan”.
- [ ] Closing a period requires a final confirmation showing its date range and key totals.
- [ ] Correction history displays source record, before/after, reason and related events.
- [ ] TOKO MODE is the active visual system.

## Responsive and accessibility

- [ ] Test 320, 360, 390, 430, 768, 1024, 1280 and 1440 px widths.
- [ ] No unintended horizontal overflow.
- [ ] Touch targets are at least 44×44 CSS px.
- [ ] Keyboard, focus-visible, contrast and reduced-motion behavior are checked.
- [ ] Large Rupiah values and long Indonesian labels are readable.

## PWA and security

- [ ] Service worker caches static shell/assets only.
- [ ] All `/api/*` routes are network-only and never cached.
- [ ] No database credentials appear in frontend bundle.
- [ ] Owner key and database URL are server-side secrets only.

A gate is complete only with a reproducible test, assertion, or QA evidence. A passing unit test is not proof of a Cloud Run or Neon integration.
