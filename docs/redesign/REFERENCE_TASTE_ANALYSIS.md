# Reference Taste Analysis — TOKO SAKALA Luxury Bento Overhaul

- **Audit Pipeline**: `ui-skills-root` -> `extract-taste` -> `baseline-ui` -> `improve-ui`
- **Audited Surface**: `apps/web/` (`Beranda`, `CatatBottomSheet`, `Stok`, `Laporan`, `Kelola`, `FloatingDock`)
- **Primary Visual Truth**: 5 reference screenshots supplied by the user (`Beranda Royal Violet`, `Bottom Sheet Catat Transaksi`, `Laporan`, `Kelola`, `Beranda Champagne Gold + Deep Teal`).
- **Google Sites Link Check**: `https://sites.google.com/d/1lbYDEy6nmI_L8geIajk62elUzvO-cgSu/p/1u5gUD7yjK-0SavMEN-YxtY8EHf54RWC-/edit` returned `HTTP/2 302` redirecting to `accounts.google.com/ServiceLogin` (editor locked behind authentication). Per workflow rules, full extraction was completed directly from the 5 visual screenshots.
- **Hard Guardrails**: Zero `backdrop-blur` (`backdrop-filter: none !important`), zero IndexedDB / offline ledger, zero barcode scanning, zero changes to `packages/core/*`, `apps/server/*`, or `db/neon/*`.

---

## 1. Visual & Token Extraction (`extract-taste` & `baseline-ui`)

### 1.1 Color Palette Matrix (Measured from Reference + WCAG AA Contrast Verified)

| Role | Royal Violet (`amethyst`) | Champagne Gold (`gold`) | Sovereign Emerald (`emerald`) | Obsidian Noir (`obsidian`) |
|---|---|---|---|---|
| **Canvas** (`--canvas`) | `#F6F5FB` | `#FDF9F1` | `#FAF8F5` | `#0B0E14` |
| **Card Surface** (`--paper`) | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#131822` |
| **Subtle Surface** (`--surface-subtle`) | `#EEEBFA` | `#F7EFE0` | `#F3EFE8` | `#1B2230` |
| **Primary Ink** (`--ink`) | `#18142B` | `#241703` | `#111827` | `#F8FAFC` |
| **Muted Ink** (`--muted`) | `#484266` | `#5C431C` | `#475569` | `#94A3B8` |
| **Hero Gradient** (`--hero-gradient`) | `135deg, #7454FF -> #5B38F5` | `135deg, #F5BE4F -> #DF9B24` | `135deg, #064E3B -> #047857` | `135deg, #16202E -> #0A2E26` |
| **Hero Watermark Circles** (`--hero-watermark`) | `rgba(255, 255, 255, 0.15)` | `rgba(255, 255, 255, 0.28)` | `rgba(217, 155, 38, 0.18)` | `rgba(229, 169, 59, 0.13)` |
| **Hero Foreground** (`--hero-fg`) | `#FFFFFF` | `#241703` | `#FFFFFF` | `#F8FAFC` |
| **Primary Action Pill** | `#5B38F5` (fg `#FFFFFF`) | `#F5BE4F` (fg `#241703`) | `#064E3B` (fg `#FFFFFF`) | `#E5A93B` (fg `#140F03`) |
| **Secondary Action Pill** | `#EEEBFA` (fg `#4D28DB`) | `#134E4A` Deep Teal (fg `#FFFFFF`) | `#E7F5EF` (fg `#064E3B`) | `#241D11` (fg `#FCD34D`) |
| **Pastel Card 1 (Sales / Omzet)** | `#F1EEFC` | `#FDF3DF` | `#F2EFFC` | `#1A1D2B` |
| **Pastel Card 2 (Purchases / Costs)** | `#FCEEEE` | `#E6F2F2` | `#FCEEEE` | `#24181E` |
| **Pastel Card 3 (Today Profit / Stock)** | `#FDF4E7` | `#FCEEEE` | `#FDF4E7` | `#241E15` |
| **Pastel Card 4 (Units / Sold)** | `#EAF6F0` | `#EEF5EA` | `#EAF6F0` | `#12231E` |
| **Rim Light Border** (`--rim-light`) | `rgba(24, 20, 43, 0.06)` | `rgba(36, 23, 3, 0.07)` | `rgba(15, 23, 42, 0.06)` | `rgba(255, 255, 255, 0.08)` |

### 1.2 Typography & Optical Rupiah Scale

- **Primary UI Font**: `"Plus Jakarta Sans", Inter, system-ui, sans-serif` (`tabular-nums` globally enforced on currency, stock quantities, percentages, timestamps).
- **Editorial Accent Font**: `"Instrument Serif"` (subtle italic inflection for editorial moments where appropriate without hurting retail legibility).
- **Type Hierarchy**:
  - Greeting Line 1 (Time greeting): `12px`, weight `500`, color `--muted` (`Selamat pagi,` / `Selamat siang,` / `Selamat sore,` / `Selamat malam,`).
  - Greeting Line 2 (Store / Owner Title): `18px`, weight `800`, letter-spacing `-0.02em`, color `--ink` (`Toko Sakala`).
  - Hero Primary Rupiah Figure: `clamp(28px, 6.8vw, 36px)`, weight `800`, `letter-spacing: -0.025em`; `Rp` rendered at `0.62em`, weight `600`, `opacity: 0.75`, top cap-height aligned (`align-items: flex-start`); privacy mode renders `Rp ••••••`.
  - Section Kicker (`SERING DIPAKAI`, `KEPERLUAN BIAYA`): `12px`, uppercase, weight `700`, letter-spacing `0.05em`, color `--muted`.
  - Section Titles (`Hari ini`, `Laba rugi`, `Aktivitas Kasir Terbaru`): `17px–18px`, weight `800`, color `--ink`.
  - Minimum readable UI font size: **`12px`** (never sub-12px body or operational labels).

### 1.3 Geometry, Spacing, Touch Targets & Elevation

- **Corner Radii**:
  - Hero Card: `28px` (`rounded-[28px]`)
  - Bottom Sheet Top Corners: `32px` (`rounded-t-[32px]`)
  - Secondary Bento Cards, Nominal Input Card, Reports Chart Card, Laba Rugi Summary Card: `24px` (`rounded-[24px]`)
  - 2×2 Pastel KPI Cards & Kelola Navigation Cards: `22px` (`rounded-[22px]`)
  - Quick Action Pills, Floating Stadium Dock, Active Dock Capsule, Date Month Switcher, Primary Submit CTA, Dark `#111827` Multi-Select Dock: `999px` (`rounded-full`)
  - Quick Grid Icon Tiles (`SERING DIPAKAI`): `18px–20px`; Inner Icon Plates: `12px–14px`
- **Elevation (Zero-Blur & No Heavy Ink Borders)**:
  - Single subtle ambient shadow (`0 2px 6px rgba(15, 23, 42, 0.02), 0 10px 24px -10px rgba(15, 23, 42, 0.06)`) paired with hairline `1px solid var(--rim-light)`.
  - Hard zero-blur rule: `backdrop-filter: none !important` globally; modals/sheets use solid opaque tinted scrims.
- **Touch Targets & Ergonomics**:
  - Minimum interactive hitboxes `44×44px`; Floating Stadium Dock height `62px`, active tab pill `height: 46px`, inactive tab circle `46×46px`, center `+` action `48×48px`; quick action pills `min-height: 48px`.

---

## 2. Screen-by-Screen Reference Anatomy Mapping

1. **Beranda**:
   - **Header**: `TS` circular avatar (`44×44px`) + 2-line greeting (`Selamat siang,` / `Toko Sakala`) + circular notification bell (`44×44px`) opening `"Pengingat & Status Kas"` sheet.
   - **Hero Card**: Gradient card with dual corner radial watermark circles, top-right circular eye toggle (`44×44px`), label (`Sisa setoran perlu diterima` / `Perkiraan sisa setoran`), optical-kerned Rupiah display (`Rp` + masked `••••••` support), status pill + action CTA button, hairline divider, and 2-column footer metrics (`↙ Kas Bersih` & `↗ Belanja & Biaya`).
   - **Action Row (3 Controls)**: Primary capsule (`+ Catat`), Secondary capsule (`Cek Stok` — rendered in **Deep Teal `#134E4A`** with white text on Champagne Gold theme, and tinted capsule on other light themes), Circular icon button (`Setoran`).
   - **Today Section & 2×2 Pastel Grid**: `"Hari ini"` + formatted date on right -> 4 pastel cards (`Omzet Bersih`, `Belanja & Biaya`, `Nilai Stok Toko · N pcs`, `Item Terjual`) with `36×36px` rounded icon boxes and clear semantic vector icons.
   - **Recent Cashier Activity**: Header with count badge + `Pilih` (dark `#111827` bulk dock) + `Lihat semua`, single Bento card with `ml-[52px]` hairline dividers and swipe-to-void + 5s Undo.
2. **Bottom Sheet `+ Catat`**:
   - Solid opaque dark scrim (no blur), `rounded-t-[32px]` drawer with drag handle, title `Catat transaksi` + circular `X`.
   - 4-way segmented capsule tabs (`Belanja`, `Biaya Toko`, `Rusak`, `Prive`).
   - Giant nominal card (`Rp` + big input + `000` pill multiplier).
   - `SERING DIPAKAI` `4×2` tile grid + `Semua kategori` full-width pill with item count badge + chevron.
   - Pack & moving-average HPP calculator (`jumlah × isi = total pcs` + `modal/pcs` powered by `packages/core` `calculatePurchasePreview`).
   - 2-column `Tanggal` & `Catatan` (`opsional`) + full-width `Simpan` pill CTA.
3. **Stok & Katalog**:
   - Temporal Headline Bar + 3-column pastel Bento summary strip (`Total Stok`, `Potensi Jual`, `Belum Terjual`) + `Katalog` vs `Cek Sisa Stok` segmented tabs + ExpandableSearch, Filter sheet, Odometer stepper quick popover, multi-select bulk check (`Dicek ✓`).
4. **Laporan & Setoran**:
   - Top header `Laporan` + circular print/refresh button + rounded-full Period/Month capsule switcher (`< Bulan Tahun >`).
   - Interactive `6 bulan terakhir` twin-bar Bento chart with single-pill readout (`<Bulan>: Rp <Nominal>`) and 2-dot legend.
   - `Laba rugi` section header with `Bagikan` button + structured Bento financial breakdown slabs + Employee Setoran reconciliation & printable receipt sheet.
5. **Kelola Hub**:
   - Top header `Kelola` + circular sync button + Store Profile Bento card (`TS` • `Toko Sakala`) + individual Bento menu cards (`Menu, Kemasan & HPP`, `Setoran & Tutup Kas`, `Biaya Rutin`, `Catat Barang Rusak`, `Koreksi & Audit Ledger`, `Tampilan & Tema Mewah`) + live 4-theme Luxury Bento selector.
6. **Floating Stadium Dock**:
   - Centered floating pill (`rounded-full`, `height: 62px`). Active tab expands into capsule (`Icon + Label`); inactive tabs remain compact icon-only circles around center circular `+` button. Automatically hides when bulk multi-select dark `#111827` bar is active.

---

## 3. Forensic Gap Audit (`improve-ui`)

| # | Gap Identified | Evidence in `apps/web/` | Concrete Plan | Target Scope |
|---|---|---|---|---|
| 1 | **Champagne Gold secondary pill lacks Deep Teal `#134E4A`** | `styles.css` lines 9714–9730 use `var(--brand-tint)` (`#E6F1F1`) for `.home-quick-pill-secondary`, whereas `step_45_media_4` uses Deep Teal `#134E4A` fill with `#FFFFFF` text and Gold `#F5BE4F` for the primary `+ Catat` pill. | Add dedicated `--quick-primary-bg/fg` and `--quick-secondary-bg/fg` tokens per theme (`gold` -> `#F5BE4F`/`#241703` & `#134E4A`/`#FFFFFF`) while preserving existing contrast test tokens. | `styles.css` |
| 2 | **Beranda greeting duplicates `"Toko Sakala"` & adds extra header noise** | `App.tsx` lines 3930–3933 render `Selamat pagi, Toko Sakala` on line 1 AND `Toko Sakala` on line 2, plus a bulky `Ringkasan Toko` block above period tabs. | Render strict 2-line greeting (`Selamat siang,` on line 1, `Toko Sakala` on line 2) matching `step_45_media_1` / `step_45_media_4`, and streamline period + date bar above Hero card. | `App.tsx`, `styles.css` |
| 3 | **`CatatBottomSheet` lacks live pack & HPP preview** | `CatatBottomSheet.tsx` lines 363–425 show qty stepper and unit chips without live `jumlah × isi = total pcs` & moving-average HPP feedback. | Integrate `calculatePurchasePreview` from `@/engine/v1/engineBridge` inside `CatatBottomSheet` to render a crisp live breakdown pill (`N × M = X pcs · Modal Rp Y/pcs`). | `CatatBottomSheet.tsx`, `styles.css` |
| 4 | **Laporan lacks `< Bulan Tahun >` capsule switcher & `Bagikan` Laba Rugi header** | `App.tsx` lines 6890–6905 show uppercase `RENTANG WAKTU` + plain date chip, without `< prev | period | next >` step navigation or `Bagikan` share trigger on Laba rugi. | Add pill period stepper `< [Tanggal/Bulan] >` (shifts `ringkasanAnchorDate` by `ringkasanPeriod`) and add `Laba rugi` header row with functional `Bagikan` summary share action. | `App.tsx`, `styles.css` |
| 5 | **Kelola hub misses top-right sync icon button & 6 explicit store tools** | `App.tsx` lines 7960–8050 have 5 nav cards (`Biaya`, `Laporan`, `Riwayat`, `Katalog`, `Pengaturan`) without top-right refresh button or direct `Setoran & Tutup Kas` / `Catat Barang Rusak` shortcuts. | Add circular sync button in Kelola header and present the 6 structured Bento menu cards (`Menu, Kemasan & HPP`, `Setoran & Tutup Kas`, `Biaya Rutin`, `Catat Barang Rusak`, `Koreksi & Audit Ledger`, `Tampilan & Tema Mewah`). | `App.tsx` |
