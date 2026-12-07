# Reference Implementation Plan — TOKO SAKALA (`apps/web/`)

- **Governing Specs**: `docs/redesign/REFERENCE_TASTE_ANALYSIS.md`, `DESIGN.md`, `docs/skills/SKILL_PIPELINE.md`, `docs/skills/sakala-shop-rules/SKILL.md`.
- **Non-Negotiable Constraints**:
  - Zero edits to `packages/core/*`, `apps/server/*`, `db/neon/*`.
  - Zero `backdrop-blur`, zero IndexedDB, zero barcode scanning.
  - Maintain 100% pass on `tests/accessibility/ui-contract.test.ts` and `scripts/check-toko-mode-contrast.mjs`.

---

## 1. Screen-by-Screen Mapping & Concrete Updates

### 1.1 Theme Tokens & Champagne Gold + Deep Teal Fidelity (`apps/web/src/styles.css`)
- **Action Bar Tokens (`--quick-primary-bg/fg`, `--quick-secondary-bg/fg`)**:
  - In `[data-theme="gold"]`:
    - Primary action pill (`+ Catat`): `--quick-primary-bg: #f5be4f; --quick-primary-fg: #241703;` (matching Champagne Gold hero & button from `step_45_media_4`).
    - Secondary action pill (`Cek Stok`): `--quick-secondary-bg: #134e4a; --quick-secondary-fg: #ffffff;` (Deep Teal capsule directly from `step_45_media_4`).
    - Avatar (`TS`): warm Gold background (`#f5be4f`) with `#241703` ink.
  - In `:root` / `[data-theme="emerald"]`: `--quick-primary-bg: #064e3b; --quick-primary-fg: #ffffff; --quick-secondary-bg: #e7f5ef; --quick-secondary-fg: #064e3b;`.
  - In `[data-theme="amethyst"]`: `--quick-primary-bg: #5b38f5; --quick-primary-fg: #ffffff; --quick-secondary-bg: #eeebfa; --quick-secondary-fg: #4d28db;`.
  - In `[data-theme="obsidian"]`: `--quick-primary-bg: #e5a93b; --quick-primary-fg: #140f03; --quick-secondary-bg: #241d11; --quick-secondary-fg: #fcd34d;`.
- **Zero-Blur & Bottom Sheet Elevation**:
  - Preserve global `backdrop-filter: none !important` and solid dark scrim overlay (`rgba(15, 23, 42, 0.56)`), `rounded-t-[32px]` on `.vaul-sheet-content` mobile drawers.

### 1.2 Beranda (`apps/web/src/App.tsx`)
- **Top Greeting Bar**:
  - Left: Circular avatar `TS` (`44×44px`) + clean 2-line greeting:
    - Line 1 (`.home-greeting-sub`): time-of-day WIB greeting (`Selamat pagi,` / `Selamat siang,` / `Selamat sore,` / `Selamat malam,`).
    - Line 2 (`.home-greeting-name`): bold `Toko Sakala` (removes duplicate store name on line 1).
  - Right: Circular notification bell (`AnimatedBell`, `44×44px`) opening `"Pengingat & Status Kas"`.
- **Period Filter Strip**:
  - Compact single-row bar combining `LeafTabs` (`Hari | Minggu | Bulan | Tahun`) with compact date pill trigger on right, bringing the Hero Card cleanly into the upper mobile fold.
- **Hero Card**:
  - Gradient + dual translucent corner watermark arcs + eye privacy toggle (`Rp ••••••`) + label (`Sisa setoran perlu diterima` / `Perkiraan sisa setoran`) + status pill + CTA + hairline divider + `↙ Kas Bersih` & `↗ Belanja & Biaya`.
- **Action Row (3 Controls)**:
  - `+ Catat` (primary pill, `min-height: 48px`)
  - `Cek Stok` (secondary pill — Deep Teal `#134E4A` on Champagne Gold theme, `min-height: 48px`)
  - Circular icon button `Setoran` (`48×48px`)
- **`Hari ini` + `2×2` Pastel Grid + `Aktivitas Kasir Terbaru`**:
  - Keeps 4 pastel Bento KPI cards (`Omzet Bersih`, `Belanja & Biaya`, `Nilai Stok Toko · N pcs`, `Item Terjual`) and recent cashier activity card with `ml-[52px]` dividers, swipe-to-void + 5s Undo, and `#111827` floating multi-select bar.

### 1.3 Bottom Sheet `+ Catat` (`apps/web/src/components/ui/CatatBottomSheet.tsx`)
- **Preserve**: Solid scrim, `rounded-t-[32px]` drawer, 4 mode tabs (`Belanja`, `Biaya Toko`, `Rusak`, `Prive`), giant nominal card + `000` pill multiplier, `SERING DIPAKAI` `4×2` grid, `Semua kategori` pill (`catalog.length`), 2-column `Tanggal` & `Catatan`, and `Simpan` pill CTA.
- **Enhancement (`packages/core` Pack & HPP Calculator)**:
  - In `BELANJA` mode, call `calculatePurchasePreview` (`@/engine/v1/engineBridge`) using live `qty`, `unitsPerPack`, `numericAmount`, and `selectedProduct.sellingPricePerUnit` (converting total cost to per-pack cost cleanly for integer-safe preview, or displaying `jumlah × isi = total pcs` + `Modal ± Rp X/pcs`) inside `.catat-pack-preview-pill`.
  - Keep unit conversion, source-of-money (`Uang Toko` / `Uang Pribadi`), and `000` multiplier instant and beginner-friendly.

### 1.4 Stok & Katalog (`apps/web/src/App.tsx`)
- Preserve 3-column pastel Bento strip (`Total Stok`, `Potensi Jual`, `Belum Terjual`), `Katalog` vs `Cek Sisa Stok` segmented tabs, full-width expandable search, filter bottom sheet, Odometer stepper quick popover (`−5, −1, +1, +5, Pas, Habis`), and multi-select bulk check (`Dicek ✓`).

### 1.5 Laporan & Setoran (`apps/web/src/App.tsx`, `apps/web/src/components/ui/ReportsChartCard.tsx`)
- **Capsule Period Switcher (`< Bulan Tahun >`)**:
  - Replace the uppercase `RENTANG WAKTU` label row with a sleek rounded-full capsule switcher containing circular `<` (previous day/week/month/year) + center date/period label button (opens date picker) + circular `>` (next up to today). Keep `Hari | Minggu | Bulan | Tahun` switcher cleanly underneath.
- **`6 bulan terakhir` Interactive Twin-Bar Chart**:
  - Preserve `ReportsChartCard` with interactive month bars, readout pill (`<Bulan>: Rp <val>`), and 2-dot legend.
- **`Laba rugi` Section Header + `Bagikan`**:
  - Add clean section header `Laba rugi` paired with a `Bagikan` button (`Share2` icon) that formats a clean Indonesian text summary of current period's sales/profit/cash handover and triggers `navigator.share` (with clipboard copy + toast fallback).
- **Employee Handover (`Setoran Karyawan`)**:
  - Preserve separate expected/received/discrepancy math, causal breakdown accordion, and printable/shareable receipt modal.

### 1.6 Kelola Hub (`apps/web/src/App.tsx`)
- **Top Header**: Title `Kelola` + circular `44×44px` refresh/sync trigger button on top-right (`handleManualRefresh` / sync status).
- **Profile Card**: `TS` circular avatar + `Toko Sakala` + store product & operational summary.
- **6 Domain Bento Cards (`rounded-[22px]`, `gap-3`)**:
  1. `Menu, Kemasan & HPP` (`Harga jual, modal kemasan, margin` -> opens Stok `KATALOG`)
  2. `Setoran & Tutup Kas` (`Rekonsiliasi laci & serah terima kasir` -> opens `setoran`)
  3. `Biaya Rutin` (`Listrik, gas, perlengkapan & kasbon` -> opens `biaya`)
  4. `Catat Barang Rusak` (`Kedaluwarsa, pecah & susut modal` -> opens damage modal / stock damage flow)
  5. `Koreksi & Audit Ledger` (`Riwayat transaksi & koreksi periode` -> opens `riwayat` / `laporan` audit)
  6. `Tampilan & Tema Mewah` (`Champagne Gold, Royal Violet, Emerald, Obsidian` -> scrolls/focuses or routes to theme controls + inline `ThemeSelectorPanel`).

### 1.7 Floating Stadium Dock & Responsive Desktop Rail
- Preserve collapsing/expanding `.floating-dock` where only the active tab widens into `Icon + Text` capsule around center circular `+`, hiding smoothly whenever dark `#111827` multi-select dock is open.

---

## 2. Verification Gate (Before Completion)
1. `bun run check:contrast` — >= 4.5:1 WCAG AA across all 6 theme blocks.
2. `bun run typecheck` & `bun run lint` — 0 TypeScript or ESLint errors.
3. `bun run test` — all unit, golden, property-based, and `ui-contract.test.ts` suites PASS.
4. `bun run build` & `bun run scan:secrets` — clean production bundle & zero leaked secrets.
5. Headless Playwright responsive audit across `320, 360, 390, 430, 768, 1024, 1440` CSS px verifying zero overflow, zero blur, >= `44×44px` touch targets, smooth motion physics, and all interactive screen flows.
