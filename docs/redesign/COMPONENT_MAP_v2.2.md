# TOKO SAKALA — Component Map & Figma Handoff v2.2

Status: **implementation contract for the TOKO MODE mobile-first web application**  
Visual source of truth: `DESIGN.md` and `docs/redesign/G4_VISUAL_SYSTEM_v2.1.md`  
Business source of truth: PRD, decision register, and the existing financial engine. This document does not redefine calculations, ledger semantics, or storage.

## 1. Visual direction and product fit

TOKO SAKALA is a retail operations tool, not a personal-banking dashboard. Use a task-first hierarchy: **one next action, one priority state, then supporting figures and activity**. Do not turn every screen into a stack of balance cards.

Reference patterns are borrowed by behavior, not by copying visual identity:

| Reference | Borrow | Apply in TOKO SAKALA |
|---|---|---|
| Square | Stock adjustment reason, quantity transition, inventory audit | Cek Stok and Barang Rusak |
| Mercury | Period context, transaction grouping, precise reporting | Laporan |
| Wise | Search/filter across transaction types, export clarity | Riwayat |
| Stripe | Cross-category search and structured records | Riwayat search |
| Bank Jago | Clear separation of money sources | Sumber uang: toko/pribadi and setoran |
| GoPay | Direct primary action and explicit result feedback | Simpan Belanja, Setoran, Biaya |
| Mobbin | Real mobile task flows and control patterns | Pattern review only; do not copy screenshots |
| Dribbble | Visual exploration | Inspiration only; never evidence of functional UX |

## 2. Shared design tokens

| Token | Value | Usage |
|---|---|---|
| Paper | `#FFFDF6` | Main card and form surface |
| Canvas | `#F4F0E7` | App background |
| Ink | `#20211F` | Main text, border, primary control foreground |
| Orange | `#FF5A1F` | Primary action and priority |
| Lime | `#D7FA4A` | Selected navigation / secondary attention |
| Blue | `#2958E8` | Information and secondary action |
| Green | `#177245` | Positive status with text/icon |
| Amber | `#98500D` | Needs review with text/icon |
| Red | `#B52821` | Error/mismatch with text/icon |
| Body | 14–16px | Instructions and normal content |
| Control | 16px | Input text; prevent mobile browser auto-zoom |
| Label/meta | 12px minimum for important information | Field labels, product identity and status detail |
| Money | Tabular numerals | All rupiah and quantity totals |
| Radius | 8 / 10–12 / 14–16 / 22px | Chip / control / card / hero |
| Touch target | 44×44px minimum; 48×48px preferred | Buttons, chips, steppers and icon actions |
| Motion | 120–180ms | Press/focus/selection only; respect reduced motion |

No frosted glass, blur dock, pulse beacon, decorative glow, violet gradients, fake charts, or generic banking-style balance-card wall.

## 3. Component map

| Component ID | Canonical component / Figma name | Variants | Required states | Reuse |
|---|---|---|---|---|
| APP-01 | AppShell | mobile / desktop | loading, authenticated, owner gate | All screens |
| NAV-01 | PrimaryNavigation | bottom-5 / desktop-rail | default, selected, focus, disabled | AppShell |
| HDR-01 | ScreenHeader | home / secondary / with-action | default, focus, loading | All screens |
| SEC-01 | SectionHeader | plain / with-count / with-action | default, expanded, collapsed | All screens |
| BTN-01 | Button | primary / secondary / quiet / danger | default, pressed, focus, disabled, loading | All screens |
| BTN-02 | IconButton | standard / close / utility | default, pressed, focus, disabled | Header, sheets, forms |
| SEL-01 | SegmentedControl | 2-option / 4-option | selected, unselected, focus, disabled | Biaya, Laporan |
| FIL-01 | FilterChip | single-select / multi-select | selected, unselected, focus | Belanja, Stok, Riwayat |
| INP-01 | TextField | text / numeric / rupiah / search | empty, focus, filled, invalid, disabled | All forms |
| INP-02 | QuantityStepper | compact / stock / damage | min, normal, max, disabled | Belanja, Stok, Barang Rusak |
| MONEY-01 | MoneyValue | hero / row / compact | exact, estimate, unknown, zero | Beranda, Setoran, Laporan |
| STAT-01 | StatusPill | success / warning / danger / info / neutral | each semantic state | All screens |
| CARD-01 | SummaryPanel | priority / amount / explanation | default, selected, review | Beranda, Setoran, Laporan |
| ROW-01 | ProductRow | selectable / stock / catalog | default, selected, low-data, inactive | Belanja, Stok, Katalog |
| ROW-02 | TransactionRow | card / compact / table | default, selected, corrected, voided | Riwayat |
| DLG-01 | Dialog | confirmation / form / result | open, focus, validation, loading, error, success | All modal workflows |
| SHT-01 | BottomSheet | detail / cart / timeline | open, focus, loading, empty, error | Mobile workflows |
| FEED-01 | ActivityGroup | date-group / event-list | expanded, collapsed, empty | Beranda, Riwayat |
| EMP-01 | EmptyState | no-data / no-results / unavailable | default, recovery action | All screens |
| MSG-01 | InlineFeedback | helper / warning / error / success | semantic message | All forms |
| TOAST-01 | Toast | success / warning / error / info | announced, dismiss | Global |

Each Figma component must expose variants as component properties, not duplicated unrelated frames. Use Auto Layout for every component and keep spacing, color, typography and radius attached to shared variables.

## 4. Screen-to-component application map

| Screen | Primary task | Required shared components | Screen-specific rule |
|---|---|---|---|
| Beranda | Identify the next task | AppShell, ScreenHeader, StatusPill, SummaryPanel, Button, ActivityGroup | One priority action; do not lead with a wall of balances |
| Belanja | Record purchase | ScreenHeader, SearchField, FilterChip, ProductRow, QuantityStepper, MoneyInput, Button | Persistent cart total and explicit source of money |
| Cek Stok | Count physical stock | ScreenHeader, SearchField, FilterChip, ProductRow, QuantityStepper, Progress, Button | Show checked/total count; never mix unlike units |
| Barang Rusak | Record damaged quantity | Dialog/BottomSheet, ProductSelector, QuantityStepper, MoneyValue, InlineFeedback | Before → damaged → remaining; modal unknown stays unknown |
| Setoran | Reconcile cash received | MoneyValue, DenominationInput, StatusPill, ExplanationPanel, Button | Separate expected, received, difference; no silent match |
| Biaya & Pemasukan | Record shop cash movement | SegmentedControl, TextField, MoneyInput, SourceSelector, Button | Store cash and personal money remain distinct |
| Laporan & Penutupan | Review and close a period | PeriodSelector, SummaryPanel, MoneyRow, PeriodSnapshot, CorrectionForm | All flows follow selected period; closed snapshot is immutable |
| Koreksi & Riwayat | Find and inspect prior records | SearchField, FilterChip, SortControl, TransactionRow, CorrectionLink | Search across type/name/description/amount; no silent delete |
| Katalog Produk | Maintain product master | SearchField, CategoryFilter, ProductRow, ProductEditor, StatusPill | Clear active/inactive and known/unknown modal state |

## 5. Interaction contract

- Every clickable surface is a native button/link or has keyboard Enter and Space activation.
- Selected chips/tabs expose `aria-pressed`; disclosures expose `aria-expanded`; navigation exposes `aria-current`.
- Every dialog has an accessible name, moves focus inside, traps focus, supports Escape where cancellation is safe, and restores focus to its opener.
- Inputs have persistent labels. Rupiah and quantity controls use suitable mobile input modes.
- Error text appears next to the field and does not clear unrelated valid input.
- A preview is labelled as not saved. Only server confirmation may produce a saved/success state.
- Every disabled action has a reason where it is not self-evident.
- A result state must state the outcome, the amount, the status and the next useful action.
- Touch actions are at least 44×44px; repeated quantity controls prefer 48×48px.
- Reduced-motion preference removes nonessential movement. No pulse beacon or blur effect is used.

## 6. Figma QA checklist

- [ ] Components above are represented as reusable components with Auto Layout.
- [ ] Shared color/type/spacing/radius variables use the token values above.
- [ ] Variants exist for default, selected, focus, pressed, disabled, loading and error where applicable.
- [ ] Nine screen frames use the same component source; no locally re-created button/input variants.
- [ ] Test frames include 320, 360, 390, 430, 768 and 1440px widths.
- [ ] Long product names, large rupiah values, explicit zero, blank, unknown and error states are represented.
- [ ] Prototype connects every primary CTA and every modal close/cancel/result path.
- [ ] Handoff specifies component ID, variant, state, responsive behavior and interaction outcome.

## 7. Release rule

A visual pass cannot override business integrity. P0 financial formula, moving-average inventory, period snapshot and linked-correction rules remain release gates. This component map does not authorize Production deployment and does not turn the web application into a native Android application.
