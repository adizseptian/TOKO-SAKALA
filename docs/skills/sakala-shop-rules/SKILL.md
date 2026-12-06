---
name: sakala-shop-rules
description: Domain invariants and accounting rules for TOKO-SAKALA. Use whenever touching inventory pack math, unit cost averages, discounts, damage losses, owner withdrawals (prive), employee cash deposits, Zod schemas, or Neon PostgreSQL append-only ledger projections.
---

# TOKO SAKALA — Shop Accounting & Invariant Rules

Single source of truth for deterministic store math in `packages/core` (`src/engine/v1/calculate.ts`, `src/engine/v1/engineBridge.ts`, `src/engine/v1/purchase-preview.ts`, `src/domain/eventMapper.ts`, `src/storage/types.ts`).

## 1. Pack & Moving-Average Cost Math

- **Total incoming pieces:**
  `total_pcs = jumlah_kemasan × isi_per_kemasan` (`packs * unitsPerPack`, strictly positive safe integers).
- **Unit cost per piece (`roundHalfUp`):**
  `modal_per_pcs = Math.floor(modal_kemasan / isi_per_kemasan + 0.5)` (or `Math.floor(totalCost / totalUnits + 0.5)`).
- **Unknown modal invariant:**
  If modal is unknown (`null`/`undefined`), it MUST remain `null` (`Modal belum diketahui`) and live in `unknownUnits`, NEVER converted to `0`.
  Moving-average cost (`knownValue / knownUnits`) only averages units with known modal. When stock decreases, `unknownUnits` are consumed before `knownUnits`.

## 2. Sales & Certainty Separation

- Sales are derived from physical stock checks (`available - observedUnits` after baseline), NOT manual guesswork.
- Blank, `0`, unknown (`null`), preview, and confirmed values are strictly distinct.
- Physical units stay separate (`pcs`, `kg`, `dus`, `botol`); never sum unlike units into one scalar total.
- **Day-specific discounts (`discountDay`, `discountPerUnit`):**
  When `[prevCheck, curCheck]` crosses `discountDay`:
  - Explicit `discountSoldUnits` gives an exact deduction `discountSoldUnits * discountPerUnit`.
  - Blank `discountSoldUnits` with positive `soldInInterval` yields range `[0, soldInInterval * discountPerUnit]` and sets certainty to `PERLU_DIPERIKSA`.
- `untungKotor = max(0, grossSales - discountTotal)`.

## 3. Expenses, Other Income, Prive, and Damaged Goods Separation

- **Operational Expenses (`expense`)**:
  - `LACI`: Paid from cashier drawer; reduces both `untungBersih` and `cumulativeExpectedDeposit`.
  - `PRIBADI` / `SETORAN`: Reduces `untungBersih` without reducing the cashier's expected handover (`cumulativeExpectedDeposit`).
- **Owner Withdrawal / Prive (`owner_withdrawal`)**:
  Recorded separately from store profit and operations. Prive NEVER reduces `untungBersih` or `labaSetelahModal`; it only reduces `uangDiTangan` (`totalDeposits - purchasesFromSetoran - ownerWithdrawalsTotal`).
- **Damaged Goods (`LOSS_DAMAGE`)**:
  Reduces physical stock (`availableUnits`) and records known-cost capital loss (`damageLossTotal`) subtracted only at `labaSetelahModalDanRusak = labaSetelahModal - damageLossTotal`. It NEVER fabricates a sale and NEVER reduces employee `expectedDeposit`.

## 4. Employee Deposit & Carry-Forward Discrepancy

- `cumulativeExpectedDeposit = max(0, untungKotor.min + otherIncomeTotal - expensesLaci)`.
- `runningExpectedDeposit = max(0, cumulativeExpectedDeposit - totalDeposits)`.
- `depositDiscrepancy = totalDeposits - cumulativeExpectedDeposit` (`< 0` shortage, `> 0` surplus).
- Prior shortages carry forward automatically because `runningExpectedDeposit` deducts actual money received (`totalDeposits`), not prior target expectations.

## 5. Persistence & Architecture Guardrails

- Neon PostgreSQL is the sole transaction ledger (`apps/server` + `packages/core`). Browser must never install IndexedDB (`dexie`) or offline write queues.
- UI components must reuse `packages/core` helpers (`calculatePurchasePreview`, `runStoreFinancialEngine`, etc.) and never duplicate financial formulas.
- Corrections must link `sourceEventId` and `sourceSeq`; voiding uses append-only `record_removed` / `duplicate_marked` events, never destructive SQL deletes.
