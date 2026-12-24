---
version: alpha
name: TOKO SAKALA — Luxury Bento System
description: Mobile-first PWA retail ledger design system uniting Luxury Bento elevation, 4 real-time themes, and strict TOKO SAKALA financial clarity without backdrop blur, IndexedDB, or barcode scanning.
colors:
  canvas-primary: "#FAF8F5"
  surface-paper: "#FFFFFF"
  surface-subtle: "#F3EFE8"
  ink-primary: "#111827"
  ink-muted: "#475569"
  brand-primary: "#064E3B"
  brand-accent: "#D99B26"
  brand-tint: "#E7F5EF"
  brand-tint-text: "#064E3B"
  cta-accent: "#064E3B"
  cta-foreground: "#FFFFFF"
  gold-secondary-teal: "#134E4A"
  pastel-1: "#F2EFFC"
  pastel-2: "#FCEEEE"
  pastel-3: "#FDF4E7"
  pastel-4: "#EAF6F0"
  success-text: "#047857"
  success-surface: "#ECFDF5"
  warning-text: "#92400E"
  warning-surface: "#FEF3C7"
  danger-text: "#BE123C"
  danger-surface: "#FFF1F2"
typography:
  sans:
    fontFamily: '"Onest", Inter, system-ui, sans-serif'
    fontSize: "14px"
    lineHeight: "1.45"
    fontWeight: "400"
  control:
    fontFamily: '"Onest", Inter, system-ui, sans-serif'
    fontSize: "16px"
    lineHeight: "1.35"
    fontWeight: "500"
  hero-money:
    fontFamily: '"Onest", Inter, system-ui, sans-serif'
    fontSize: "32px"
    lineHeight: "1.05"
    fontWeight: "800"
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"Onest", Inter, system-ui, sans-serif'
    fontSize: "18px"
    lineHeight: "1.2"
    fontWeight: "700"
  meta:
    fontFamily: '"Onest", Inter, system-ui, sans-serif'
    fontSize: "12px"
    lineHeight: "1.35"
    fontWeight: "500"
rounded:
  hero: "28px"
  sheet-top: "32px"
  bento-lg: "24px"
  bento-md: "22px"
  tile: "20px"
  control: "14px"
  pill: "999px"
spacing:
  page-side: "16px"
  section-gap: "16px"
  card-gap: "12px"
  touch-min: "44px"
---

# TOKO SAKALA — Luxury Bento Design System (v3.0.0)

## Overview

**Design direction:** Modern Luxury Bento retail utility (*Catat cepat. Jelas hitungannya.*) built around calm tonal canvases, rim-lit elevated white cards (`rounded-[22px]`–`rounded-[28px]`), soft 2×2 pastel KPI tiles, optical-kerned Rupiah numerals (`tabular-nums`), and a collapsing/expanding stadium bottom dock. It keeps one-handed usability at `320px–430px` while scaling responsively to desktop (`768px–1440px`) without changing deterministic financial math (`packages/core/*`), server contracts (`apps/server/*`), or Neon PostgreSQL schemas (`db/neon/*`).

## Colors

Tokens are bound to CSS custom properties in `apps/web/src/styles.css` with WCAG AA contrast verified by `scripts/check-toko-mode-contrast.mjs` (`>= 4.5:1` across all 6 theme blocks):

- Semantic statuses (`--green`, `--amber`, `--red`) must always pair color with explicit Indonesian status text or icons (`MENUNGGU SETORAN`, `PERLU DIPERIKSA`, `COCOK`, `BELUM COCOK`).
- Neutral cash/handover states (`Penjualan terhitung`, `Kas bersih`, `Uang siap diserahkan`, `Uang di tangan`, `Modal belum diketahui`) stay distinct; never collapse multiple financial concepts into a single generic balance.

## Themes

Users switch live between 4 curated Luxury Bento themes (`[data-theme]` on `.app-frame` / `document.documentElement`):

| Theme ID | Name | Canvas | Hero Gradient | Primary Accent / Pill | Secondary Pill / Ink | Pastel 1–4 |
|---|---|---|---|---|---|---|
| `emerald` (default) | **Sovereign Emerald** | `#FAF8F5` | `135deg, #064E3B -> #047857` | `#064E3B` (fg `#FFFFFF`) | `#E7F5EF` (fg `#064E3B`) | `#F2EFFC`, `#FCEEEE`, `#FDF4E7`, `#EAF6F0` |
| `gold` | **Champagne Gold Luxury** | `#FDF9F1` | `135deg, #F5BE4F -> #DF9B24` | `#F5BE4F` (fg `#241703`) | Deep Teal `#134E4A` (fg `#FFFFFF`) | `#FDF3DF`, `#E6F2F2`, `#FCEEEE`, `#EEF5EA` |
| `amethyst` | **Royal Amethyst Bento** | `#F6F5FB` | `135deg, #7454FF -> #5B38F5` | `#5B38F5` (fg `#FFFFFF`) | `#EEEBFA` (fg `#4D28DB`) | `#F1EEFC`, `#FCEEEE`, `#FDF4E7`, `#EAF6F0` |
| `obsidian` | **Obsidian Noir & Gold** | `#0B0E14` | `135deg, #16202E -> #0A2E26` | `#E5A93B` (fg `#140F03`) | `#241D11` (fg `#FCD34D`) | `#1A1D2B`, `#24181E`, `#241E15`, `#12231E` |

## Typography

- Primary UI family: `"Onest", Inter, system-ui, sans-serif` (`400–800` static weights bundled locally); default prose uses `proportional-nums` while numeric counters, tables, and money use `tabular-nums`.
- Optical Rupiah (`<MoneyDisplay />`): `align-items: baseline` consistently across the app; `Rp` renders at `clamp(11.5px, 0.72em, 16px)` (`max(11.5px, 0.8em)` for `sm`/`inline`), `font-weight: 500`, `opacity: 1` (inherits accessible contrast); negative values use true typographical minus `\u2212`; privacy mode renders `Rp ••••••`.
- Minimum operational text size is strictly `12px` (`var(--type-meta-size)`), and interactive inputs/selects/textareas use `16px` (`var(--type-control-size)`) to prevent iOS Safari auto-zoom. Placeholder text uses dedicated `--placeholder` tokens verified `>= 4.5:1`.

## Layout

- **Mobile-first base (`320px–430px`)**: `16px` horizontal viewport padding (`12px` compact spacing allowed at `320px` chart edges to protect `44px` hitboxes).
- **Desktop (`>= 901px`)**: Persistent left side rail replaces the mobile floating stadium dock; multi-column Bento summaries expand responsively without trapping desktop inside a fixed phone width.
- **Touch target invariant**: All interactive buttons, icon triggers, dock items, and segmented tabs enforce minimum `44×44 CSS px` (`--control-touch-min: 44px`).

## Elevation & Depth

- **Rim-Lit Ambient Surface**: White/tinted elevated cards use `border: 1px solid var(--rim-light)` and subtle ambient shadow (`0 2px 6px rgba(15,23,42,0.02), 0 14px 34px -10px rgba(15,23,42,0.07)`).
- **Strict Zero-Blur Guarantee**: `backdrop-filter: none !important` and `-webkit-backdrop-filter: none !important` apply globally; bottom sheets and modals use solid opaque dark scrims.

## Shapes

- **Hero Bento Card**: `28px` corner radius with dual corner translucent watermark arcs (`::before` & `::after`), zero heavy border.
- **Bottom Sheet**: `32px` top corner radius, top drag pill, circular `44×44px` close button.
- **KPI & Menu Cards**: `22px`–`24px` radius (`2×2` pastel KPI cards, Kelola menu rows, Reports chart card).
- **Stadium Controls**: `999px` pill radius on Floating Dock, active dock tab, quick action pills, month switcher capsule, and dark `#111827` multi-select dock.

## Components

- **Beranda**: 2-line greeting (`Selamat siang,` / `Toko Sakala`) + circular avatar & notification bell -> Gradient Hero Card (eye privacy toggle, status badge, CTA, `↙ Kas Bersih` & `↗ Belanja & Biaya`) -> 3-control quick pill bar (`+ Catat`, `Cek Stok`, circular `Setoran`) -> `Hari ini` 2×2 pastel Bento grid -> `Aktivitas Kasir Terbaru` with `ml-[52px]` hairline dividers and swipe-to-void + 5s Undo.
- **CatatBottomSheet (`+ Catat`)**: 4-mode pill tabs (`Belanja`, `Biaya Toko`, `Rusak`, `Prive`), giant nominal card + `000` multiplier pill, `SERING DIPAKAI` `4×2` quick grid, `Semua kategori` pill, live `calculatePurchasePreview` pack & HPP calculator (`jumlah × isi = total pcs` & moving-average modal/pcs), 2-col `Tanggal` & `Catatan`, and `Simpan` stadium CTA.
- **Stok & Katalog**: Temporal Headline Bar, 3-col pastel summary strip, `Katalog` vs `Cek Sisa Stok` tabs, expandable search, filter sheet, Odometer stepper quick popover, and multi-select `Dicek ✓` dark dock.
- **Laporan & Setoran**: Pill period/month switcher (`< Bulan Tahun >`), interactive `6 bulan terakhir` twin-bar chart with single-pill readout + legend, `Laba rugi` header with `Bagikan` summary trigger, and Employee Setoran reconciliation + receipt modal.
- **Kelola Hub**: Store profile card + 6 domain Bento menu cards (`Menu, Kemasan & HPP`, `Setoran & Tutup Kas`, `Biaya Rutin`, `Catat Barang Rusak`, `Koreksi & Audit Ledger`, `Tampilan & Tema Mewah`) + inline 4-theme switcher.
- **Floating Stadium Dock**: Only the active tab expands to pill (`Icon + Label`); inactive tabs collapse to compact circular icons around centered `+` trigger. Automatically hides when `#111827` multi-select bar is active.

## Do's and Don'ts

### DO
- Keep all business math in `packages/core/*` (`calculatePurchasePreview`, `calculatePeriodSummary`, `runStoreFinancialEngine`).
- Keep blank, `0`, unknown (`Modal belum diketahui`), preview, and confirmed values distinct.
- Preserve `ui-contract.test.ts` keyboard (`Enter`/`Space`), `aria-pressed`, `tabular-nums`, and business microcopy guarantees.

### DON'T
- Never use `backdrop-blur` / frosted glass anywhere in CSS or components.
- Never add IndexedDB (`dexie`), browser-local transaction stores, offline write queues, or barcode scanners.
- Never modify `apps/server/*`, `packages/core/*`, or `db/neon/*` during UI redesign work.
- Never use direct SQL deletes or rollback shortcuts on immutable Neon ledger events.
