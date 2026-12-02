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
