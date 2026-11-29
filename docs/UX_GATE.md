# UX Gate — Production Online Application

This gate applies to the current production architecture: mobile-first web UI → Cloudflare Worker → Neon PostgreSQL.

## Data and transaction integrity
- [ ] No browser-side transaction database or hidden offline write queue.
- [ ] When the Worker/API is unavailable, financial writes remain disabled and no success state is shown.
- [ ] The UI reloads the authoritative event stream after a successful write.
- [ ] Every transaction confirmation reflects a successful server response.
- [ ] Unknown values remain distinct from confirmed zero.
- [ ] No sample or fabricated transaction is shown as production data.
- [ ] Cash-only behavior is consistent; no non-cash payment fields, controls, or totals are presented.

## Information and calculations
- [ ] Each money value has a clear label and period.
- [ ] Setoran breakdown reconciles exactly to the financial engine output.
- [ ] Sales, discounts, other income, drawer expenses, received handover, and difference are distinct.
- [ ] The UI does not calculate a second version of business formulas.
- [ ] Closed-period snapshots remain immutable.
- [ ] Corrections are appended and linked to the period and source record.

## Usability
- [ ] Main screen shows no more than five key numbers/statuses.
- [ ] One primary action is obvious on each screen.
- [ ] Forms use concise Indonesian labels and direct examples.
- [ ] Preview is labelled “Pratinjau — belum disimpan”.
- [ ] Validation errors appear beside the relevant field and preserve user input.
- [ ] Unknown, blank, zero, and confirmed values have distinct presentations.
- [ ] Status uses text/icon as well as color.
- [ ] Every control works or is visibly disabled with a reason.

## Toko Mode visual consistency
- [ ] `src/styles.css` is the source of visual tokens.
- [ ] `DESIGN.md` is the single visual direction: Toko Mode (orange, lime, charcoal, blue).
- [ ] No competing Field Ledger, Deep Teal, or Warm Ivory design direction remains active.
- [ ] Shared controls use the same typography, spacing, border, radius, and state tokens.
- [ ] No decorative card or motion reduces readability.

## Responsive and accessibility
- [ ] Test 320, 360, 390, 430, 768, 1024, 1280, and 1440 CSS px.
- [ ] No unintended horizontal page overflow.
- [ ] Touch targets are at least 44×44 CSS px.
- [ ] Focus-visible, keyboard, contrast, and reduced-motion states are checked.
- [ ] Long Indonesian labels, large Rupiah values, blank fields, and Rp0 are tested.

## Evidence rule
A checkbox is checked only when a reproducible test, screenshot, or code-level assertion supports it. “Implemented” is not the same as “tested”. Production database writes must never be used as test fixtures.

## P1 execution evidence — 29 November 2026

The following implementation changes are now present on `fix/p0-p1-stock-deposit-ux`:

- Narrow-screen layout hardening adds `min-width: 0` to shrinkable content containers, constrains four-column quick actions with `minmax(0, 1fr)`, and wraps quick-action labels. It does not conceal page overflow with a global horizontal clip.
- The 320–380 px header reduces the action-button gap and the outer header gap. The test diagnostic reports the exact elements extending past the viewport.
- Transaction diagnostics are held in memory for the current UI session only. They record stage, elapsed milliseconds, event count, expected/observed ledger sequence, HTTP status, and a sanitized machine-readable error code. They do not record event IDs, idempotency keys, payloads, access keys, raw error messages, or product/customer descriptions.
- A successful batch response is followed by a read-back comparison of the complete attempted event set against the authoritative ledger. A mismatch does not show a success state and locks further writes pending a fresh authoritative session load.
- Playwright coverage now exercises the nine P1 destinations (with Barang Rusak tested as a modal launched from Cek Stok) at 320, 360, 390, 430, 768, 1024, 1280, and 1440 CSS px. The overflow assertion reports offending elements rather than suppressing the failure.
- Playwright transaction scenarios assert that normal commit and ambiguous-response recovery produce a safe diagnostic, and that the diagnostic does not expose the preview owner key or product data.

### CI status

- Verify workflow for commit `81d99dfed121c3789fedcff1c114aa78b37ceba5`: **passed** (unit tests, TypeScript, production build).
- Quality Gate for the same commit: secret scan and unit/build stage have passed; browser smoke tests are still running. Do not treat the overall P1 gate as passed until the browser step is completed successfully.
- Live Preview owner-authenticated transaction verification, manual screen-reader review, and physical Android Chrome review remain separate release checks; mocked Worker Playwright coverage does not replace them.

A checkbox above remains unchecked until its specific evidence is completed. This progress note does not declare all nine screens fully accepted.