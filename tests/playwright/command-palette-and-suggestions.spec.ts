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
  ];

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
  await expect(page.getByRole("button", { name: "Buka Cari dan Perintah Cepat" })).toBeVisible({
    timeout: 10000,
  });

  return { events };
}

test.describe("Beranda Command Palette & Non-blocking Cross-Period Product Suggestions", () => {
  test("places Command Palette next to Biaya, shows grouped PI->PIA predictions instantly, and customizes shortcuts", async ({ page }) => {
    test.setTimeout(60_000);
    await openSeededCrossPeriodStore(page);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });

      const quickRow = page.locator(".home-quick-actions-row");
      const biayaBtn = quickRow.getByRole("button", { name: "Biaya" });
      const cmdBtn = quickRow.getByRole("button", { name: "Buka Cari dan Perintah Cepat" });

      await expect(biayaBtn).toBeVisible();
      await expect(cmdBtn).toBeVisible();

      const biayaBox = await biayaBtn.boundingBox();
      const cmdBox = await cmdBtn.boundingBox();
      expect(biayaBox).not.toBeNull();
      expect(cmdBox).not.toBeNull();
      expect(cmdBox!.height, `cmd button height >=44 at ${width}px`).toBeGreaterThanOrEqual(44);
      // Command Palette sits directly to the right of Biaya on same horizontal baseline
      expect(cmdBox!.x).toBeGreaterThan(biayaBox!.x);
      expect(Math.abs(cmdBox!.y - biayaBox!.y)).toBeLessThanOrEqual(4);

      const docWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(docWidth, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
    }

    // Exercise live running predictions "PI" -> "PIA" and pin customization
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buka Cari dan Perintah Cepat" }).click();

    const searchInput = page.getByRole("combobox");
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeFocused();

    // Customize toggle & pinning check
    await page.getByRole("button", { name: "Atur" }).click();
    await page.getByRole("button", { name: /Sematkan Riwayat Catatan/i }).click();
    await page.getByRole("button", { name: "Selesai" }).click();

    const startedAt = Date.now();
    await searchInput.fill("PI");

    const resultsListbox = page.getByRole("listbox", { name: "Hasil prediksi dan perintah cepat" });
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
  });

  test("enforces strict query-driven name-only autocomplete (0 on empty, PI->PIA, MI->Mie*) and saves across closed periods", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { events } = await openSeededCrossPeriodStore(page);
    const initialCount = events.length;

    // Open Catat Transaksi -> Produk Baru
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await page.getByRole("button", { name: "Produk Baru" }).click();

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

    // 3. Type "MI" -> instant pure name-only list with "Mie Gemez" and "Mie Sukses"
    const miTypedAt = Date.now();
    await nameInput.fill("MI");
    await expect(suggestionList).toBeVisible();
    expect(Date.now() - miTypedAt).toBeLessThan(400);
    const miTexts = (await suggestionList.getByRole("option").allInnerTexts()).map((t) => t.trim());
    expect(miTexts.sort()).toEqual(["Mie Gemez", "Mie Sukses"]);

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
