# TOKO SAKALA — UI/UX Contract

**Status:** Active product-interface contract  
**Updated:** 2 December 2026  
**Applies to:** Mobile-first web application and responsive desktop layout

Dokumen ini menjadi acuan UI/UX terkini. Detail visual yang lebih lama tetap dapat dipakai selama tidak bertentangan dengan keputusan bisnis dan aturan interaksi di sini.

## 1. Product and architecture boundaries

- The product is an online, mobile-first application. The mobile layout is authoritative; desktop is an expanded workspace, not a separate product.
- Frontend implementation uses React and TypeScript. The interface communicates only with the application API. It must not know database credentials, SQL roles, or provider-specific internals.
- The current target backend is Node.js/TypeScript and Neon PostgreSQL is the single transaction database. The API is the only gateway to that database.
- The UI must not expose Cloudflare Worker, Neon, Node.js, SQL, migration, sequence number, or infrastructure diagnostics as ordinary user-facing language.
- One owner accesses the store through the owner session. Never display the secret key after entry and never write it into browser storage.
- No offline transaction mode, IndexedDB transaction database, local transaction mirror, or background write queue. When connectivity or API availability is lost, all server-changing actions are disabled. An unsubmitted form may remain in current page memory only; warn before navigation, refresh, or closing when it would be lost.
- No non-cash payment controls, fields, totals, labels, filters, or report categories. Record and reconcile cash-only operations.
- The AI assistant is not required for any workflow. It may be offered later as an optional draft helper; it must never save or alter financial data automatically.

## 2. Non-negotiable interaction principles

1. Jangan membuat pengguna memahami sistem. Buat sistem yang memahami pengguna.
2. Pengguna mencatat kejadian; sistem memakai business engine untuk menghitung hasil.
3. Jangan meminta ulang informasi yang sudah diketahui dengan aman dari produk, periode, atau riwayat.
4. Sisa stok adalah input fisik; jumlah terjual adalah hasil perhitungan engine.
5. Restock di tengah minggu tidak membuka periode baru.
6. Histori harga, kemasan, modal, dan transaksi tidak boleh ditimpa.
7. Selisih stok tidak otomatis dianggap sebagai penjualan.
8. Penjualan, uang diterima, uang siap diserahkan, biaya, modal, dan laba adalah nilai yang berbeda. Jangan gabungkan dengan label “saldo”.
9. Modal yang belum diketahui tidak boleh ditampilkan sebagai Rp0.
10. Blank, explicit zero, unknown, estimate, confirmed, and incomplete are distinct states.
11. Closed-period snapshots are immutable. A later change is a linked correction event, not an edit to old history.
12. Committed financial records do not expose direct delete or payload-rollback actions. A change after commit must follow the linked correction workflow.
13. Jangan menampilkan “Tersimpan” sebelum API mengonfirmasi commit.
14. Jangan meminta pengguna mencatat nihil setiap hari bila memang tidak ada kejadian yang perlu dicatat.

## 3. Information hierarchy and visual direction

Keep the active TOKO MODE visual language:
- Paper: `#FFFDF6`
- Canvas: `#F4F0E7`
- Ink: `#20211F`
- Orange action: `#FF5A1F`
- Lime selection: `#D7FA4A`
- Blue secondary: `#2958E8`
- Semantic green, amber, and red always paired with a written label and, where useful, an icon.

Design the balance first, then beauty, then motion. Preserve readable financial facts before decoration. Use bold, clear type, consistent geometry, deliberate whitespace, and tactile ink outlines. No violet, glassmorphism, blur, glow, animated gradients, pulse indicators, decorative charts, fake growth figures, or generic walls of metric cards.

- App background uses canvas; forms and readable data surfaces use paper.
- Use orange for the one primary action, not every button.
- Use lime for a selected state; blue for secondary navigation or information.
- Money and quantities use tabular numerals and Indonesian formatting.
- Body text is 14–16px. Important labels and metadata are at least 12px. Inputs are 16px.
- Main controls are at least 44×44 CSS px; numeric steppers preferably 48×48px.
- Inputs have a persistent label, visible focus ring, clear unit, and field-level validation.
- Respect safe areas, keyboard visibility, reduced motion, and 200% zoom.

## 4. Application navigation

Five mobile destinations, in this order:

1. **Beranda** — store condition, one priority issue, next useful action.
2. **Catat** — the central quick action; the visible label must say “Catat”, not an unlabeled plus icon.
3. **Stok** — physical remaining stock by product and correct unit.
4. **Setoran** — employee-to-owner cash handover and reconciliation.
5. **Lainnya** — costs and other cash movements, reports, history, product catalog, settings.

Desktop replaces the bottom navigation with one left rail. Never display both navigation systems at once. Supporting screens show a back action and a clear title. Back navigation should preserve a safe draft; if it would discard a draft, ask before discarding.

## 5. Screen contracts

### 5.1 Owner access

- One short explanation: “Masukkan kunci pemilik untuk membuka data toko.”
- Password field has a persistent label, show/hide control if supported, and a submit action.
- Never show the key in plain text by default, URL, localStorage, logs, toast, or analytics.
- Loading, invalid key, rate-limited, unavailable API, and expired session have distinct messages.
- Do not render store data before the owner session is validated.

### 5.2 Beranda

The first screen answers: what needs attention, what is the next action, and whether data is ready.

Order:
1. Store identity, current date, and discreet connection/data state.
2. One priority panel: the most important action or reconciliation status, with one clear CTA.
3. Four quick tasks at most, with icon plus label.
4. Compact financial summary using explicit meanings: Penjualan terhitung, Modal barang terjual, Biaya toko, and Laba bersih estimasi.
5. Recent activity with date, type, amount, and status.

Do not show a single ambiguous balance. Do not show placeholder zeroes as if activity existed. If no activity exists, say “Belum ada catatan hari ini” and offer the relevant first action. If data is stale or incomplete, state this and link to the records requiring review.

### 5.3 Catat belanja

Use one task-focused, vertical flow:
1. Select/search product.
2. Enter package count and package unit.
3. Show the package conversion (e.g. 1 dus = 24 pcs) beside the quantity.
4. Enter purchase price per package.
5. Optionally enter selling price per unit when it is known.
6. Select source of money only when the business rule requires it: Uang toko, Uang pribadi, or Belum diketahui.
7. Review the result before commit.

Preview must show package count, converted units, total purchase cost, and the per-unit cost from the purchase note only when it can be calculated. Unknown selling price and unknown modal remain unknown, not zero. The purchase-note unit cost is not presented as the final moving cost of all stock. Validate missing product, negative and fractional quantities, unsupported unit conversions, and unsafe numeric ranges. Save only through the API and show success only after confirmed commit.

### 5.4 Stok

- Search and category filters appear above the product list.
- Every row identifies product, physical unit, quantity field, and completion state.
- “— / Belum diisi” means no count has been entered. “0” means the owner explicitly counted zero. “Belum diketahui” means the value cannot safely be determined.
- Use whole-number numeric entry and a stepper. Reject decimal quantities instead of silently rounding or truncating them. Do not combine pcs, kg, liters, bottles, or other unlike units into one physical total.
- Summary shows checked items / total items and the number still unchecked.
- A count is not complete until the server confirms it. A connection failure must not make the UI appear saved.

### 5.5 Setoran karyawan

The task is to compare the amount the employee should hand over with the cash actually received by the owner.

Show the layers without merging their meaning:
- **Penjualan kotor terhitung** — supporting reference calculated from remaining-stock records, before discounts.
- **Uang siap setoran** — amount the employee should hand over, as returned by the locked business engine.
- **Uang diterima pemilik** — amount actually received and entered by the owner.
- **Selisih** — comparison result, explained in plain language as short or excess.

Use the statuses COCOK, PERLU DIPERIKSA, BELUM COCOK, and MENUNGGU SETORAN according to the locked business rules. Never infer theft, automatically settle a difference, or invent a formula in the UI. The screen is cash-only. Review related sales, expenses, other income, unknown entries, and prior deposits as required by the calculation engine. “Setoran” means employee-to-owner handover, not a bank deposit.

### 5.6 Biaya dan pemasukan

- Show only supported cash movements.
- Expense input uses description, amount, date when required, and the correct money source when relevant.
- Keep Uang toko, Uang pribadi, and Belum diketahui separate. A personal expense must not be deducted from shop cash without an explicit accounting rule.
- Other income and owner withdrawal are separate event types, not silently merged with sales or expenses.
- Show the effect on shop cash in the review step, using the server/domain calculation.
- The overview label is “Total Biaya Tercatat” unless a true date-filtered period total is being shown; do not label all-time totals as “periode ini”.
- Prive is a separate owner-withdrawal event, not an operating expense.
- No non-cash payment method or field may appear.

### 5.7 Laporan

- The selected anchor date and period (Hari/Minggu/Bulan/Tahun) appear before their period totals.
- Period totals use events within the selected range. Inventory, cash-in-hand, and other state values must be labelled as positions up to the range end, not mistaken for period flows.
- Use the locked nine-step profit-and-loss definitions; UI labels may explain them but must not redefine the formulas.
- Clearly distinguish sales, cost of goods sold, gross profit, other income, expenses, and net profit estimate.
- A cumulative post-cost result must be explicitly labelled “Kumulatif” and identify the as-of date. Never mix it silently with selected-period totals.
- Unknown profit or cost results say “Belum dapat dihitung”; never display a zero fallback when the source value is unknown.
- On mobile, stack concise rows; do not compress a desktop table into unreadable columns.
- PDF/print is the currently exposed report output. Do not imply an Excel export control exists until it is implemented. Any later PDF/Excel export must show progress, file name, result, and retry path; never claim an export exists before generation completes.

### 5.8 Riwayat dan koreksi

- Search across product, event type, ID, amount, note, and detail values.
- Filters and sort controls expose their selected states.
- Record rows identify date/time, event type, amount, status, and whether a correction is linked. Prive is listed separately from operating expenses.
- Corrections appear as their own History activity and have a filter. The detail shows the original record ID, the source event ID and sequence number, any related source event IDs, old/new values, and the reason.
- A new correction is disabled when the original active source event cannot be resolved. A correction to a stock count must also identify its related sale event when that sale exists.
- Corrections may target a closed period or an open date range. Open-range corrections are allowed only when the range is valid, has ended, and does not overlap any closed-period snapshot; they do not receive a closed-period ID.
- Closed-period records and snapshots remain immutable. The correction flow shows the original and proposed values, explains the impact, and appends a new correction event after confirmation.
- No direct delete, silent edit, or payload-rollback action for committed financial history.

### 5.9 Katalog produk

- Show name, category, physical unit, package conversion, sale price, and modal certainty.
- Unknown modal is visibly “Belum diketahui”; do not coerce it to zero.
- Preserve historical price and package information. Changes create new effective values; prior records remain interpretable.
- Warn about duplicates and mixed-unit entry before saving.

### 5.10 Pengaturan

- Keep access/session, store identity, display preferences, and data tools in separate groups.
- Show user-facing status such as “Data siap digunakan”, “Koneksi terputus”, or “Perlu coba lagi”. Do not mention Neon, Worker, Node.js, API endpoints, or device IDs.
- Data-sample load/remove and session actions that require the server are disabled when offline or when the data session is not ready.
- No cloud-backup option is advertised while the product has no supported owner-facing cloud-backup workflow.
- Backup/export and high-risk data actions use explicit scope and a staged confirmation.
- No casual “reset all data” action.

## 6. Global states and feedback

| State | What the user sees | Allowed behavior |
|---|---|---|
| Initial loading | Skeletons preserving layout; “Memuat data toko…” | No financial zeroes or editable forms before required data arrives |
| Ready | “Data siap digunakan” | Enabled actions according to role and business state |
| Saving | “Menyimpan…” on the active action | Prevent duplicate submission; keep entered values |
| Saved | “Tersimpan” plus amount/result | Only after server confirms commit |
| Connection lost | “Koneksi terputus. Catatan belum dikirim.” | Disable server-changing actions; do not queue transactions |
| API unavailable | “Data toko belum dapat dimuat. Coba lagi.” | Retry; never show stale data as current without a stale label |
| Validation error | Message beside the affected field | Preserve unrelated valid entries |
| Sequence conflict | “Data berubah di perangkat lain. Data terbaru dimuat; periksa kembali.” | Refresh authoritative state; require explicit retry |
| Unknown value | “Belum diketahui” | Keep unknown separate from zero |
| Empty state | Why the list is empty plus one relevant action | No fake examples presented as production records |

Toast messages are short and factual. The result screen or inline status carries the full meaning. No toast may say “saved” before server confirmation.

## 7. Responsive and accessibility gates

- Verify 320, 360, 390, 430, 768, 1024, and 1440 CSS px.
- No body-level horizontal overflow. Long product names, long rupiah values, 0, blank, unknown, errors, and empty lists must remain legible.
- Bottom navigation must not cover the last input or primary CTA. Respect device safe-area insets.
- Keyboard focus must remain visible. Dialogs have an accessible name, focus management, Escape behavior when safe, and focus restoration.
- Every custom interactive surface supports keyboard activation. Selected state uses `aria-pressed`; disclosure uses `aria-expanded`; current navigation uses `aria-current`.
- Color is never the only carrier of status. Reduced-motion settings remove nonessential movement.
- Run Android Chrome checks on a physical phone after automated viewport tests.

## 8. Release boundary

A visual pass cannot override business integrity. UI work must not change ledger event semantics, business formulas, moving-average costing, period snapshots, idempotency, sequence control, or linked corrections. The interface must remain independent of whether the API is hosted on the current environment or the future Node.js hosting target. No production deployment is authorized by this document.
