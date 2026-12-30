import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const appScreenFiles = [
  "apps/web/src/App.tsx",
  "apps/web/src/screens/BerandaView.tsx",
  "apps/web/src/screens/StokCekView.tsx",
  "apps/web/src/screens/BarangView.tsx",
  "apps/web/src/screens/SetoranScreen.tsx",
  "apps/web/src/screens/LaporanScreen.tsx",
  "apps/web/src/screens/RiwayatScreen.tsx",
  "apps/web/src/screens/BiayaScreen.tsx",
  "apps/web/src/screens/AppModals.tsx",
  "apps/web/src/screens/modals/ProductModals.tsx",
  "apps/web/src/screens/appShared.tsx",
  "apps/web/src/components/ui/PlatinumCardChrome.tsx",
];

const appSource = appScreenFiles
  .map((relPath) => readFileSync(resolve(process.cwd(), relPath), "utf8"))
  .join("\n");
const cssSource = readFileSync(resolve(process.cwd(), "apps/web/src/styles.css"), "utf8");

describe("TOKO MODE shared interaction contract", () => {
  it("gives every custom role=button surface Enter and Space activation", () => {
    const roleButtons = appSource.match(/\srole="button"/g) ?? [];
    const keyboardHandlers = appSource.match(/onKeyDown=\{handleRoleButtonKeyDown\}/g) ?? [];
    expect(roleButtons.length).toBeGreaterThan(0);
    expect(keyboardHandlers).toHaveLength(roleButtons.length);
  });

  it("exposes selected state for filter and segmented controls", () => {
    const selectedStates = appSource.match(/aria-pressed=\{/g) ?? [];
    expect(selectedStates.length).toBeGreaterThanOrEqual(16);
  });

  it("keeps the shared visual consistency rules in the final CSS layer", () => {
    expect(cssSource).toContain("--control-touch-min: 44px");
    expect(cssSource).toContain(".floating-dock");
    expect(cssSource).toContain("backdrop-filter: none !important");
  });

  it("keeps the mobile primary action visibly labeled", () => {
    expect(appSource).toContain('aria-label="Catat"');
    expect(appSource).toContain('<span className="dock-center-label">Catat</span>');
    expect(cssSource).toContain(".dock-center-label");
  });

  it("keeps infrastructure and device diagnostics out of owner-facing navigation", () => {
    expect(appSource).not.toContain("Penyimpanan Server Neon");
    expect(appSource).not.toContain("Terhubung ke Neon");
    expect(appSource).not.toContain("ID: {deviceId.substring");
  });

  it("uses business language for the handover screen", () => {
    expect(appSource).toContain("{currentScreen === 'setoran' && 'Setoran Mitra'}");
    expect(appSource).not.toContain("TOKO MODE v2.1");
  });

  it("uses a task-first home priority panel without decorative finance ornaments", () => {
    expect(appSource).toContain("home-priority-panel");
    expect(appSource).toContain("Saldo Akhir Toko");
    expect(appSource).toContain("Setoran Mitra");
    expect(appSource).toContain("Setoran Lebih");
    expect(cssSource).toContain(".home-priority-panel");
    expect(appSource).not.toContain("Guilloche Watermark");
    expect(appSource).not.toContain("Audit Siap");
    expect(appSource).not.toContain("Terverifikasi Lengkap");
  });

  it("keeps the cash handover values and statuses separate", () => {
    expect(appSource).toContain("Penjualan kotor terhitung");
    expect(appSource).toContain("Uang siap setoran");
    expect(appSource).toContain("Uang diterima pemilik");
    expect(appSource).toMatch(/MENUNGGU SETORAN|Menunggu setoran/);
    expect(appSource).toMatch(/PERLU DIPERIKSA|Perlu diperiksa/);
    expect(appSource).toMatch(/\bCOCOK\b|'Cocok'/);
    expect(appSource).toMatch(/BELUM COCOK|Kurang setor/);
    expect(appSource).toMatch(/Lebih setor/);
    expect(cssSource).toContain(".slip-sales-reference");
    expect(cssSource).toContain(".slip-reconcile-content");
  });

  it("does not offer payload rollback for committed financial records", () => {
    expect(appSource).not.toContain("handleUndoSave");
    expect(appSource).not.toContain("Urungkan (Undo)");
    expect(appSource).not.toContain("previousPayload");
    expect(appSource).not.toContain("previousSnapshot");
  });

  it("does not expose direct delete actions for financial history", () => {
    expect(appSource).not.toContain("Hapus Catatan Ini");
    expect(appSource).not.toContain("handleDeleteRecord");
    expect(appSource).not.toContain("deleteAction:");
  });

  it("does not use violet as an interface accent", () => {
    expect(appSource).not.toContain("'purple'");
    expect(appSource).not.toContain("#f3e8ff");
    expect(cssSource).not.toContain(".jewel-plate.purple");
    expect(cssSource).not.toContain("#7e22ce");
  });

  it("links each new correction to an active immutable source event", () => {
    const panel = readFileSync(resolve(process.cwd(), "apps/web/src/components/PeriodManagementPanel.tsx"), "utf8");
    const helpers = readFileSync(resolve(process.cwd(), "packages/core/src/domain/correction-helpers.ts"), "utf8");
    const resolver = readFileSync(resolve(process.cwd(), "packages/core/src/domain/correction-source.ts"), "utf8");
    expect(panel).toContain("findActiveCorrectionSourceEvent");
    expect(panel).toContain("buildImmutableCorrectionSubmission");
    expect(panel).toContain("Referensi sumber tidak tersedia");
    expect(panel).toContain("!sourceEvent");
    expect(helpers).toContain("findActiveCorrectionSourceEvent");
    expect(helpers).toContain("sourceEventId: sourceEvent.id");
    expect(helpers).toContain("sourceSeq: sourceEvent.seq");
    expect(helpers).toContain("relatedSourceEventIds");
    expect(resolver).toContain("supersedes_event_id");
  });

  it("allows corrections in open ranges without overlapping a closed snapshot", () => {
    const panel = readFileSync(resolve(process.cwd(), "apps/web/src/components/PeriodManagementPanel.tsx"), "utf8");
    expect(panel).toContain('correctionPeriodId === "OPEN_RANGE"');
    expect(panel).toContain("!rangeValid || !periodComplete || overlap");
    expect(panel).toContain("selectedPeriod.isClosed ? { closedPeriodId: selectedPeriod.id } : {}");
    expect(panel).toContain("Rentang aktif bertumpang-tindih");
    expect(panel).toContain("Periode belum ditutup");
  });

  it("shows correction events and Prive in the financial history", () => {
    expect(appSource).toContain("docPayload.corrections || []");
    expect(appSource).toContain("type: 'koreksi'");
    expect(appSource).toContain("type: 'prive'");
    expect(appSource).toContain("'prive', 'koreksi'");
    expect(appSource).toContain("Catatan sumber");
  });

  it("uses the selected date range for report totals, pure Mitra-Owner cash, and range-scoped damage", () => {
    expect(appSource).toContain("calculatePeriodSummary(docPayload, catalogList, ringkasanRange.start, ringkasanRange.end)");
    expect(appSource).toContain("runStoreFinancialEngine(docPayload, catalogList, ringkasanRange.end)");
    expect(appSource).toContain("ringkasanData.totalStockRetailPotential");
    expect(appSource).toContain("ringkasanData.expensesOperational");
    expect(appSource).toContain("ringkasanData.cashInHandPure");
    expect(appSource).toContain("ringkasanData.damageUnits");
    expect(appSource).toContain("Setoran Lebih");
    expect(appSource).toContain("Divisi Analisa Untung by Modal (Khusus)");
    expect(appSource).not.toContain("Biaya Operasional (+ Diskon)");
    expect(appSource).not.toContain('<span className="laporan-row-name">Penjualan Kotor</span>');
    expect(appSource).not.toContain("laporanAsOfEngine.cashInHand");
  });

  it("keeps unknown modal and blank opening stock distinct from zero", () => {
    expect(appSource).toContain("Modal belum diketahui");
    expect(appSource).toContain("newModalPerPcs === null");
    expect(appSource).toContain("isFilled ? `Stok ${physicalVal}` : 'Isi stok'");
    expect(appSource).toContain("inputMode=\"numeric\"");
  });

  it("disables server-changing actions when the data is unavailable", () => {
    expect(appSource).toContain("disabled={!serverDataLoaded || !syncStatus.isOnline || checkedCount === 0}");
    expect(appSource).toContain("disabled={!serverDataLoaded || !syncStatus.isOnline}");
  });

  it("shows calculated stock sales and owner withdrawals in history", () => {
    expect(appSource).toContain("const relatedSale = (docPayload.salesRecords || []).find");
    expect(appSource).toContain("Terjual dihitung");
    expect(appSource).toContain("Pengambilan pemilik (prive)");
    expect(appSource).toContain("typeLabel: 'Prive'");
  });

  it("does not expose internal event UUIDs in correction history details", () => {
    expect(appSource).toContain("Catatan sumber #");
    expect(appSource).toContain("Event #");
    expect(appSource).not.toContain("correction.sourceEventId || 'ID belum tersedia'");
  });

  it("keeps optional owner modal profit isolated from employee handover targets", () => {
    expect(appSource).toContain("Estimasi Keuntungan Pemilik (Opsional)");
    expect(appSource).toContain("Tidak memengaruhi transaksi harian maupun target setoran mitra");
    expect(appSource).toContain("Belum dapat dihitung");
    expect(appSource).not.toContain("laporanAsOfEngine.labaSetelahModal?.min ?? 0");
  });

  it("uses neutral settings language and hides obsolete backup claims", () => {
    expect(appSource).toContain("Pengaturan</span>");
    expect(appSource).not.toContain("Pengaturan & Cadangan");
    expect(appSource).not.toContain("cloud & data contoh");
  });

  it("labels opening stock separately from follow-up sales calculation", () => {
    expect(appSource).toContain("Simpan Stok Awal");
    expect(appSource).toContain("Simpan & Hitung Penjualan");
    expect(appSource).toContain("stockActionLabel");
  });

  it("consolidates manual discounts inside Biaya / Pengeluaran without weekday locks", () => {
    const catatSource = readFileSync(
      resolve(process.cwd(), "apps/web/src/components/ui/CatatBottomSheet.tsx"),
      "utf8",
    );
    expect(appSource).toContain("expenseCategory === 'DISKON'");
    expect(appSource).toContain("Diskon");
    expect(catatSource).toContain("expenseCategory === 'DISKON'");
    expect(catatSource).toContain("Hari Diskon (Opsional · Berlaku Kapan Saja)");
    expect(appSource).not.toContain("perforated-ticket-row");
  });

  it("keeps high-frequency screen labels on the 12px readability token", () => {
    expect(cssSource).toContain("Keep high-frequency task labels readable");
    expect(cssSource).toContain("font-size: var(--type-meta-size) !important;");
    expect(cssSource).toContain(".stock-product-specs,");
    expect(cssSource).toContain(".slip-metric-label,");
    expect(cssSource).toContain(".biaya-source-sub,");
  });

  it("keeps Hero and employee handover readiness independent from missing product modal", () => {
    expect(appSource).toContain("const needsReview = storeSummary.depositCertainty !== 'PASTI'");
    expect(appSource).toContain("storeSummary.depositCertainty !== 'PASTI'");
    expect(appSource).toContain("issue.code === 'PRODUCT_NOT_CHECKED' || issue.code === 'UNKNOWN_MODAL_SOLD'");
  });

  it("keeps resilient lazyWithRetry, BentoSkeleton fallbacks, zero blur, and 44px chips consistent", () => {
    const extraFiles = [
      "apps/web/src/screens/CatatScreen.tsx",
      "apps/web/src/screens/PengaturanScreen.tsx",
      "apps/web/src/screens/modals/FilterModals.tsx",
      "apps/web/src/components/ResponsiveSheet.tsx",
    ];
    for (const relPath of extraFiles) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      expect(content).not.toMatch(/\blazy\(/);
    }
    for (const relPath of appScreenFiles) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      expect(content).not.toMatch(/\blazy\(/);
      expect(content).not.toContain("sakala-skeleton");
    }
    const authCss = readFileSync(resolve(process.cwd(), "apps/web/src/auth-shell.css"), "utf8");
    expect(authCss).not.toMatch(/filter:\s*blur\(/);
    expect(cssSource).not.toMatch(/filter:\s*blur\(/);
    expect(cssSource).toMatch(/\.quick-nominal-chip\s*\{[^}]*min-height:\s*44px/);
  });
});

