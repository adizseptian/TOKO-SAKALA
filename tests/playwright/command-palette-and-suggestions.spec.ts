import { expect, test, type Page } from "@playwright/test";

async function openSeededCrossPeriodStore(page: Page) {
  let currentSeq = 13;
  const events: Array<Record<string, unknown>> = [
    {
      id: "evt-pia",
      seq: 1,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:00:00.000Z",
      payload: {
        id: "prod-pia",
        name: "PIA",
        category: "Snack",
        unit: "Toples (20 pcs)",
        packSize: 20,
        costPerPack: 40_000,
        sellingPricePerUnit: 3_000,
        icon: "🥟",
        active: false,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-pia",
    },
    {
      id: "evt-aqua",
      seq: 2,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:05:00.000Z",
      payload: {
        id: "prod-aqua",
        name: "Aqua Botol 600ml",
        category: "Minuman",
        unit: "Dus (24 pcs)",
        packSize: 24,
        costPerPack: 48_000,
        sellingPricePerUnit: 3_000,
        icon: "🥤",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-aqua",
    },
    {
      id: "evt-purch-pia-1",
      seq: 3,
      kind: "purchase",
      occurred_at: "2026-10-02T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-10-02T08:00:00.000Z",
      payload: {
        id: "purch-pia-1",
        occurredAt: "2026-10-02T08:00:00.000Z",
        productId: "prod-pia",
        packs: 1,
        unitsPerPack: 20,
        totalCost: 40_000,
        sourceMoney: "SETORAN",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-purch-pia-1",
    },
    {
      id: "evt-mov-pia-in-1",
      seq: 4,
      kind: "stock_movement",
      occurred_at: "2026-10-02T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-10-02T08:00:00.000Z",
      payload: {
        id: "mov-pia-in-1",
        occurredAt: "2026-10-02T08:00:00.000Z",
        productId: "prod-pia",
        type: "IN_PURCHASE",
        quantity: 20,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-pia-in-1",
    },
    {
      id: "evt-mov-pia-chk-1",
      seq: 5,
      kind: "stock_movement",
      occurred_at: "2026-10-10T18:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-10-10T18:00:00.000Z",
      payload: {
        id: "mov-pia-chk-1",
        occurredAt: "2026-10-10T18:00:00.000Z",
        productId: "prod-pia",
        type: "CHECK_ADJUSTMENT",
        quantity: 0,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-pia-chk-1",
    },
    {
      id: "evt-purch-pia-2",
      seq: 6,
      kind: "purchase",
      occurred_at: "2026-11-03T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-11-03T08:00:00.000Z",
      payload: {
        id: "purch-pia-2",
        occurredAt: "2026-11-03T08:00:00.000Z",
        productId: "prod-pia",
        packs: 1,
        unitsPerPack: 20,
        totalCost: 42_000,
        sourceMoney: "SETORAN",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-purch-pia-2",
    },
    {
      id: "evt-mov-pia-in-2",
      seq: 7,
      kind: "stock_movement",
      occurred_at: "2026-11-03T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-11-03T08:00:00.000Z",
      payload: {
        id: "mov-pia-in-2",
        occurredAt: "2026-11-03T08:00:00.000Z",
        productId: "prod-pia",
        type: "IN_PURCHASE",
        quantity: 20,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-pia-in-2",
    },
    {
      id: "evt-mov-pia-chk-2",
      seq: 8,
      kind: "stock_movement",
      occurred_at: "2026-11-12T18:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-11-12T18:00:00.000Z",
      payload: {
        id: "mov-pia-chk-2",
        occurredAt: "2026-11-12T18:00:00.000Z",
        productId: "prod-pia",
        type: "CHECK_ADJUSTMENT",
        quantity: 0,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-pia-chk-2",
    },
    {
      id: "evt-exp-diskon-pia",
      seq: 9,
      kind: "expense",
      occurred_at: "2026-11-05T10:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-11-05T10:00:00.000Z",
      payload: {
        id: "exp-diskon-pia",
        occurredAt: "2026-11-05T10:00:00.000Z",
        description: "Diskon PIA Akhir Pekan",
        amount: 5_000,
        sourceMoney: "LACI",
        expenseCategory: "DISKON",
        discountDay: "Minggu",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-exp-diskon-pia",
    },
    {
      id: "evt-cp-1",
      seq: 10,
      kind: "period_closed",
      occurred_at: "2026-11-01T01:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-11-01T01:00:00.000Z",
      payload: {
        id: "cp-1",
        periodStart: "2026-10-01T00:00:00.000Z",
        periodEnd: "2026-10-31T23:59:59.000Z",
        closedAt: "2026-11-01T01:00:00.000Z",
        label: "Periode Oktober 2026",
        totalSales: 60_000,
        totalExpenses: 0,
        totalDeposits: 0,
        finalCashBalance: 60_000,
        isLocked: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-cp-1",
    },
    {
      id: "evt-cp-2",
      seq: 11,
      kind: "period_closed",
      occurred_at: "2026-12-01T01:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-01T01:00:00.000Z",
      payload: {
        id: "cp-2",
        periodStart: "2026-11-01T00:00:00.000Z",
        periodEnd: "2026-11-30T23:59:59.000Z",
        closedAt: "2026-12-01T01:00:00.000Z",
        label: "Periode November 2026",
        totalSales: 60_000,
        totalExpenses: 5_000,
        totalDeposits: 0,
        finalCashBalance: 115_000,
        isLocked: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-cp-2",
    },
    {
      id: "evt-mie-gemez",
      seq: 12,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:10:00.000Z",
      payload: {
        id: "prod-mie-gemez",
        name: "Mie Gemez",
        category: "Snack",
        unit: "Pack (10 pcs)",
        packSize: 10,
        costPerPack: 15_000,
        sellingPricePerUnit: 2_000,
        icon: "🍜",
        active: false,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie-gemez",
    },
    {
      id: "evt-mie-sukses",
      seq: 13,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:15:00.000Z",
      payload: {
        id: "prod-mie-sukses",
        name: "Mie Sukses",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 100_000,
        sellingPricePerUnit: 3_000,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie-sukses",
    },
    {
      id: "evt-mie-sedap",
      seq: 14,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:20:00.000Z",
      payload: {
        id: "prod-mie-sedap",
        name: "Mie Sedaap Goreng",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 108_000,
        sellingPricePerUnit: 3_500,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie-sedap",
    },
    {
      id: "evt-mie-instan-kuah",
      seq: 15,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:25:00.000Z",
      payload: {
        id: "prod-mie-kuah",
        name: "Mie Kuah Soto Spesial",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 102_000,
        sellingPricePerUnit: 3_000,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie-kuah",
    },
    {
      id: "evt-minyak-kita",
      seq: 16,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:30:00.000Z",
      payload: {
        id: "prod-minyak-kita",
        name: "MinyakKita Pouch 1L",
        category: "Lainnya",
        unit: "Dus (12 pcs)",
        packSize: 12,
        costPerPack: 180_000,
        sellingPricePerUnit: 17_000,
        icon: "📦",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-minyak-kita",
    },
  ];
  currentSeq = 16;

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, previewMode: false }),
    });
  });

  await page.route("**/api/v1/events**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      const url = new URL(req.url());
      const afterSeq = Number(url.searchParams.get("afterSeq") || "0");
      const sliced = events.filter((e) => Number(e.seq) > afterSeq);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: sliced, nextAfterSeq: currentSeq }),
      });
      return;
    }

    if (req.method() === "POST") {
      const body = req.postDataJSON() as {
        events?: Array<{
          id: string;
          kind: string;
          occurredAt: string | null;
          occurredPrecision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
          idempotencyKey: string;
          payload: Record<string, unknown>;
          supersedesEventId?: string | null;
        }>;
      };
      const inserted = (body.events || []).map((ev) => {
        currentSeq += 1;
        const row = {
          id: ev.id,
          seq: currentSeq,
          kind: ev.kind,
          occurred_at: ev.occurredAt,
          occurred_precision: ev.occurredPrecision,
          recorded_at: new Date().toISOString(),
          payload: ev.payload,
          supersedes_event_id: ev.supersedesEventId ?? null,
          idempotency_key: ev.idempotencyKey,
        };
        events.push(row);
        return row;
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: inserted, duplicate: false, lastSeq: currentSeq }),
      });
      return;
    }

    await route.continue();
  });

  await page.goto("/");
  const splash = page.locator(".sakala-splash");
  if (await splash.isVisible().catch(() => false)) {
    await splash.click({ timeout: 1500 }).catch(() => {});
  }
  await expect(page.locator(".home-saka-btn")).toBeVisible({
    timeout: 10000,
  });

  return { events };
}

test.describe("Beranda Cari Sheet & Non-blocking Cross-Period Product Suggestions", () => {
  test("launches Cari from topbar SAKA, keeps 3 quick pills balanced, styles clean search pill, and shows grouped PI->PIA predictions", async ({ page }) => {
    test.setTimeout(60_000);
    await openSeededCrossPeriodStore(page);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });

      const quickRow = page.locator(".home-quick-actions-row");
      const cekBtn = quickRow.getByRole("button", { name: /Cek Stok/i });
      const setoranBtn = quickRow.getByRole("button", { name: /Setoran/i });
      const biayaBtn = quickRow.getByRole("button", { name: "Biaya", exact: true });
      const topSakaBtn = page.locator(".home-saka-btn");

      await expect(cekBtn).toBeVisible();
      await expect(setoranBtn).toBeVisible();
      await expect(biayaBtn).toBeVisible();
      await expect(quickRow.getByRole("button", { name: "Cari", exact: true })).toHaveCount(0);
      await expect(topSakaBtn).toBeVisible();

      const sakaBox = await topSakaBtn.boundingBox();
      const cekBox = await cekBtn.boundingBox();
      const biayaBox = await biayaBtn.boundingBox();
      expect(sakaBox).not.toBeNull();
      expect(cekBox).not.toBeNull();
      expect(biayaBox).not.toBeNull();
      expect(sakaBox!.height, `Topbar SAKA button height >=44 at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(sakaBox!.width, `Topbar SAKA button width >=44 at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(biayaBox!.height, `Biaya button height >=44 at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(Math.abs(biayaBox!.y - cekBox!.y)).toBeLessThanOrEqual(4);

      const docWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(docWidth, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
    }

    // Exercise Cari sheet from Topbar SAKA trigger, focus ring cleanliness, separated Atur Pintasan, and PI -> PIA predictions
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".home-saka-btn").click();

    await expect(page.getByRole("heading", { name: "Cari", exact: true })).toBeVisible();
    // No visible subtitle / truncated description and zero ⌘ symbols
    await expect(page.locator(".vaul-sheet-desc:visible")).toHaveCount(0);
    await expect(page.locator(".vaul-sheet-content")).not.toContainText("⌘");

    const searchInput = page.locator("#command-palette-input");
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeFocused();
    // Ensure input itself has zero inner focus outline/box-shadow/border double box inside rounded search pill
    const inputRing = await searchInput.evaluate((el) => {
      const cs = getComputedStyle(el);
      const pill = el.closest(".cmd-search-bar");
      const pcs = pill ? getComputedStyle(pill) : null;
      return {
        boxShadow: cs.boxShadow,
        borderWidth: cs.borderTopWidth,
        outlineStyle: cs.outlineStyle,
        pillRadius: pcs?.borderRadius ?? "",
      };
    });
    expect(inputRing.boxShadow).toBe("none");
    expect(inputRing.borderWidth).toBe("0px");
    expect(inputRing.outlineStyle).toBe("none");
    expect(parseFloat(inputRing.pillRadius)).toBeGreaterThanOrEqual(40);

    // Customize mode strictly separates from quick search and stays compact 1-line per item
    await page.getByRole("button", { name: "Atur" }).click();
    await expect(page.getByRole("heading", { name: "Atur Pintasan", exact: true })).toBeVisible();
    await expect(searchInput).toHaveCount(0);
    await expect(page.locator(".cmd-customize-sub")).toHaveCount(0);
    await page.getByRole("button", { name: /Sematkan Riwayat Catatan/i }).click();
    await page.getByRole("button", { name: "Selesai" }).click();

    await expect(page.getByRole("heading", { name: "Cari", exact: true })).toBeVisible();
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeFocused();

    const startedAt = Date.now();
    await searchInput.fill("PI");

    const resultsListbox = page.getByRole("listbox", { name: "Hasil prediksi dan pintasan" });
    await expect(resultsListbox.getByRole("option", { name: /^PIA/i }).first()).toBeVisible();
    const renderElapsedMs = Date.now() - startedAt;
    expect(renderElapsedMs).toBeLessThan(400);

    await expect(resultsListbox.getByText("Katalog / Stok")).toBeVisible();
    await expect(resultsListbox.getByText("Belanja / Batch")).toBeVisible();
    await expect(resultsListbox.getByText("Biaya & Diskon")).toBeVisible();
    await expect(resultsListbox.getByText("Riwayat Catatan")).toBeVisible();
    await expect(resultsListbox.getByText("Siklus / Periode")).toBeVisible();

    // Click direct action on PIA batch
    await resultsListbox.getByRole("option", { name: /Catat Belanja: PIA/i }).click();
    await expect(page.getByRole("heading", { name: "Catat Transaksi" })).toBeVisible();

    // Close and launch "Catat Diskon Baru" from Topbar SAKA -> lands directly on Diskon sub-mode
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Catat Transaksi" })).toBeHidden();
    await page.locator(".home-saka-btn").click();
    await searchInput.fill("diskon");
    await resultsListbox.getByRole("option", { name: "Catat Diskon Baru" }).click();
    await expect(page.getByRole("heading", { name: "Catat Transaksi" })).toBeVisible();
    await expect(page.locator(".catat-biaya-top-switch").getByRole("button", { name: "Diskon", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("uses horizontal quick-select suggestion bar without cramped vertical scroll, simplifies Tambah Produk Baru, and saves across closed periods", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { events } = await openSeededCrossPeriodStore(page);
    const initialCount = events.length;

    // Open Catat Transaksi -> Produk Baru
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await page.getByRole("button", { name: "Produk Baru" }).click();

    await expect(page.getByRole("heading", { name: "Tambah Produk Baru" })).toBeVisible();

    // Tambah Produk Baru omits icon preview card, bottom info card, secondary footer row, numbered badges, and hint cards
    await expect(page.locator(".new-prod-inset-group")).toHaveCount(0);
    await expect(page.locator(".new-prod-icon-preview")).toHaveCount(0);
    await expect(page.locator(".new-prod-info-card")).toHaveCount(0);
    await expect(page.locator(".new-prod-footer-secondary-row")).toHaveCount(0);
    await expect(page.locator(".new-prod-step-badge")).toHaveCount(0);
    await expect(page.locator(".ux-readiness-hint")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Batal", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Simpan & Belanja/ })).toHaveCount(0);

    // #np-packs & #np-packsize use Belanja-style .catat-stepper-inline inside high-contrast .new-prod-stepper-strip
    await expect(page.locator(".new-prod-stepper-strip")).toBeVisible();
    await expect(page.locator("#np-packs").locator("..")).toHaveClass(/catat-stepper-inline/);
    await expect(page.locator("#np-packsize").locator("..")).toHaveClass(/catat-stepper-inline/);
    const stepperContrastCheck = await page.evaluate(() => {
      const strip = document.querySelector(".new-prod-stepper-strip")!;
      const btn = strip.querySelector(".catat-mini-step")!;
      const stripBg = getComputedStyle(strip).backgroundColor;
      const btnBg = getComputedStyle(btn).backgroundColor;
      return { stripBg, btnBg, distinct: stripBg !== btnBg };
    });
    expect(stepperContrastCheck.distinct).toBe(true);

    const primarySaveBtn = page.locator(".new-prod-footer-primary");
    await expect(primarySaveBtn).toBeVisible();
    await expect(primarySaveBtn).toHaveClass(/is-incomplete/);
    await expect(primarySaveBtn).toHaveAttribute("data-incomplete", "true");
    await expect(primarySaveBtn).toContainText(/Belum lengkap/i);
    await primarySaveBtn.click();
    await expect(page.getByText(/Belum lengkap: isi Nama Produk dan Harga Jual/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tambah Produk Baru" })).toBeVisible();

    // Verify 320px narrow mobile stays clean without horizontal overflow
    await page.setViewportSize({ width: 320, height: 740 });
    const narrowRect = await primarySaveBtn.boundingBox();
    expect(narrowRect).not.toBeNull();
    expect(narrowRect!.height).toBeGreaterThanOrEqual(44);
    const narrowDocWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(narrowDocWidth).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 390, height: 844 });

    const nameInput = page.locator("#np-name");
    await expect(nameInput).toBeVisible();
    const suggestionList = page.getByRole("listbox", { name: "Daftar saran nama produk" });

    // 1. Focus/click while empty -> 0 suggestions
    await nameInput.click();
    await expect(suggestionList).toHaveCount(0);
    await expect(nameInput).toHaveAttribute("aria-expanded", "false");

    // 2. Whitespace-only or unmatched query -> 0 suggestions (never show full list)
    await nameInput.fill("   ");
    await expect(suggestionList).toHaveCount(0);
    await nameInput.fill("ZZZ");
    await expect(suggestionList).toHaveCount(0);

    // 3. Type "MI" -> instant single-row horizontal swipe/tap bar without vertical scroll overflow
    const miTypedAt = Date.now();
    await nameInput.fill("MI");
    await expect(suggestionList).toBeVisible();
    expect(Date.now() - miTypedAt).toBeLessThan(400);
    const miTexts = (await suggestionList.getByRole("option").allInnerTexts()).map((t) => t.trim());
    expect(miTexts.sort()).toEqual([
      "Mie Gemez",
      "Mie Kuah Soto Spesial",
      "Mie Sedaap Goreng",
      "Mie Sukses",
      "MinyakKita Pouch 1L",
    ]);

    const stripMetrics = await suggestionList.evaluate((el) => {
      const options = Array.from(el.querySelectorAll<HTMLElement>('[role="option"]'));
      const tops = new Set(options.map((opt) => Math.round(opt.getBoundingClientRect().top)));
      const minHeight = Math.min(...options.map((opt) => opt.getBoundingClientRect().height));
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        rowCount: tops.size,
        minHeight,
        docOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(stripMetrics.rowCount).toBe(1);
    expect(stripMetrics.scrollHeight).toBeLessThanOrEqual(stripMetrics.clientHeight + 2);
    expect(stripMetrics.scrollWidth).toBeGreaterThan(stripMetrics.clientWidth);
    expect(stripMetrics.minHeight).toBeGreaterThanOrEqual(44);
    expect(stripMetrics.docOverflow).toBe(false);

    // 4. Clearing back to empty -> 0 suggestions immediately
    await nameInput.fill("");
    await expect(suggestionList).toHaveCount(0);

    // 5. Type "PI" -> instant (< 400ms) pure name-only match ("PIA") with ZERO metadata
    const piTypedAt = Date.now();
    await nameInput.fill("PI");
    const piaOption = suggestionList.getByRole("option", { name: "PIA", exact: true });
    await expect(piaOption).toBeVisible();
    expect(Date.now() - piTypedAt).toBeLessThan(400);

    // Strict verification: NO category, unit, price, stock, archived status, cycle, date, or action buttons
    await expect(piaOption).toHaveText("PIA");
    const listText = (await suggestionList.innerText()).trim();
    expect(listText).toBe("PIA");
    await expect(page.locator(".np-reuse-choice-box")).toHaveCount(0);

    // Click suggestion -> fills input with "PIA" & immediately closes suggestion list
    await piaOption.click();
    await expect(nameInput).toHaveValue("PIA");
    await expect(suggestionList).toHaveCount(0);

    // Submit save in active period (must NOT show 'Produk dengan nama tersebut sudah ada.')
    await page.getByRole("button", { name: /Simpan Batch \(\+20 pcs\)/i }).click();
    await expect(page.getByText("Produk dengan nama tersebut sudah ada.")).toHaveCount(0);

    // Verify new active-period event was appended & both closed periods remain untouched
    await expect.poll(() => events.length).toBeGreaterThan(initialCount);
    const closedPeriodEvents = events.filter((e) => e.kind === "period_closed");
    expect(closedPeriodEvents).toHaveLength(2);
  });
});
