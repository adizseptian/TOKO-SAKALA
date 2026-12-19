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
      id: "evt-mie-sedaap",
      seq: 14,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:20:00.000Z",
      payload: {
        id: "prod-mie-sedaap",
        name: "Mie Sedaap",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 105_000,
        sellingPricePerUnit: 3_500,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie-sedaap",
    },
    {
      id: "evt-milkuat",
      seq: 15,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-10-01T01:25:00.000Z",
      payload: {
        id: "prod-milkuat",
        name: "Milkuat",
        category: "Minuman",
        unit: "Dus (24 pcs)",
        packSize: 24,
        costPerPack: 32_000,
        sellingPricePerUnit: 2_000,
        icon: "🥛",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-milkuat",
    },
  ];
  currentSeq = 15;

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
  await expect(page.getByRole("button", { name: "Buka Cari" })).toBeVisible({
    timeout: 10000,
  });

  return { events };
}

test.describe("Beranda Cari Sheet & Tambah Produk Baru UX", () => {
  test("places Cari button next to Biaya, shows grouped PI->PIA predictions instantly, and uses iOS 26 Cari sheet UI", async ({ page }) => {
    test.setTimeout(60_000);
    await openSeededCrossPeriodStore(page);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });

      const quickRow = page.locator(".home-quick-actions-row");
      const biayaBtn = quickRow.getByRole("button", { name: "Biaya" });
      const cariBtn = quickRow.getByRole("button", { name: "Buka Cari" });

      await expect(biayaBtn).toBeVisible();
      await expect(cariBtn).toBeVisible();
      await expect(cariBtn).toHaveText("Cari");
      await expect(quickRow.getByText("Perintah")).toHaveCount(0);

      const biayaBox = await biayaBtn.boundingBox();
      const cariBox = await cariBtn.boundingBox();
      expect(biayaBox).not.toBeNull();
      expect(cariBox).not.toBeNull();
      expect(cariBox!.height, `Cari button height >=44 at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(cariBox!.x).toBeGreaterThan(biayaBox!.x);
      expect(Math.abs(cariBox!.y - biayaBox!.y)).toBeLessThanOrEqual(4);

      const docWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(docWidth, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
    }

    // Exercise Cari sheet UI & live predictions "PI" -> "PIA"
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buka Cari" }).click();

    await expect(page.getByRole("heading", { name: "Cari", exact: true })).toBeVisible();
    await expect(page.getByText(/Semua Perintah|Cari & Perintah Cepat/i)).toHaveCount(0);

    const searchInput = page.getByRole("combobox");
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeFocused();

    // Ensure rounded search pill has NO double border, outline, or box background inside input on focus
    const searchStyles = await page.evaluate(() => {
      const bar = document.querySelector(".cmd-search-bar") as HTMLElement | null;
      const input = document.querySelector(".cmd-search-input") as HTMLElement | null;
      if (!bar || !input) return null;
      const barCs = getComputedStyle(bar);
      const inputCs = getComputedStyle(input);
      return {
        barRadius: parseFloat(barCs.borderTopLeftRadius),
        barBorderWidth: parseFloat(barCs.borderTopWidth),
        inputBg: inputCs.backgroundColor,
        inputShadow: inputCs.boxShadow,
        inputOutlineStyle: inputCs.outlineStyle,
        inputOutlineWidth: inputCs.outlineWidth,
        inputBorderWidth: inputCs.borderTopWidth,
      };
    });
    expect(searchStyles).not.toBeNull();
    expect(searchStyles!.barRadius).toBeGreaterThanOrEqual(20);
    expect(searchStyles!.barBorderWidth).toBeGreaterThanOrEqual(1);
    expect(searchStyles!.inputBg).toBe("rgba(0, 0, 0, 0)");
    expect(searchStyles!.inputShadow).toBe("none");
    expect(searchStyles!.inputOutlineStyle).toBe("none");
    expect(searchStyles!.inputOutlineWidth).toBe("0px");
    expect(searchStyles!.inputBorderWidth).toBe("0px");

    // Customize toggle & pinning check
    await page.getByRole("button", { name: "Atur" }).click();
    await page.getByRole("button", { name: /Sematkan Riwayat Catatan/i }).click();
    await page.getByRole("button", { name: "Selesai" }).click();

    const renderElapsedMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const input = document.querySelector("#command-palette-input") as HTMLInputElement;
          const results = document.querySelector("#command-palette-results")!;
          const t0 = performance.now();
          const obs = new MutationObserver(() => {
            if (results.textContent?.includes("PIA")) {
              obs.disconnect();
              resolve(performance.now() - t0);
            }
          });
          obs.observe(results, { childList: true, subtree: true, characterData: true });
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
          setter.call(input, "PI");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }),
    );

    const resultsListbox = page.getByRole("listbox", { name: "Hasil pencarian dan pintasan cepat" });
    await expect(resultsListbox.getByRole("option", { name: /^PIA/i }).first()).toBeVisible();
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

  test("revises Tambah Produk Baru (no step numbers/guide cards, Belanja steppers, red invalid Save, horizontal quick-pick, non-blocking save)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { events } = await openSeededCrossPeriodStore(page);
    const initialCount = events.length;

    // Open Catat Transaksi -> Produk Baru
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await page.getByRole("button", { name: "Produk Baru" }).click();

    const sheet = page.locator(".vaul-sheet-content");
    await expect(page.getByRole("heading", { name: "Tambah Produk Baru" })).toBeVisible();

    // Verify removed elements in Tambah Produk Baru
    await expect(sheet.locator(".new-prod-step-badge")).toHaveCount(0);
    await expect(sheet.locator(".new-prod-icon-preview")).toHaveCount(0);
    await expect(sheet.locator(".new-prod-info-card")).toHaveCount(0);
    await expect(sheet.locator(".new-prod-footer-secondary-row")).toHaveCount(0);
    await expect(sheet.locator(".ux-readiness-hint")).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Batal", exact: true })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: /Simpan & Belanja/i })).toHaveCount(0);

    // Verify Belanja-style warm pill tray & contrasting steppers for #np-packs & #np-packsize
    const stepperTray = sheet.locator(".np-stepper-tray");
    await expect(stepperTray).toBeVisible();
    await expect(stepperTray.locator(".np-belanja-stepper #np-packs")).toBeVisible();
    await expect(stepperTray.locator(".np-belanja-stepper #np-packsize")).toBeVisible();

    const trayContrast = await page.evaluate(() => {
      const sheetEl = document.querySelector(".vaul-sheet-content") as HTMLElement | null;
      const trayEl = document.querySelector(".np-stepper-tray") as HTMLElement | null;
      const inputEl = document.querySelector(".np-stepper-tray #np-packs") as HTMLElement | null;
      if (!sheetEl || !trayEl || !inputEl) return null;
      return {
        sheetBg: getComputedStyle(sheetEl).backgroundColor,
        trayBg: getComputedStyle(trayEl).backgroundColor,
        inputBg: getComputedStyle(inputEl).backgroundColor,
      };
    });
    expect(trayContrast).not.toBeNull();
    expect(trayContrast!.trayBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(trayContrast!.trayBg).not.toBe(trayContrast!.sheetBg);
    expect(trayContrast!.inputBg).not.toBe(trayContrast!.trayBg);

    for (const mobileW of [320, 360, 390]) {
      await page.setViewportSize({ width: mobileW, height: 844 });
      const overflowCheck = await page.evaluate(() => {
        const tray = document.querySelector(".np-stepper-tray") as HTMLElement | null;
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          trayOverflow: tray ? tray.scrollWidth - tray.clientWidth : 0,
        };
      });
      expect(overflowCheck.docOverflow, `no doc overflow at ${mobileW}px`).toBeLessThanOrEqual(0);
      expect(overflowCheck.trayOverflow, `no tray overflow at ${mobileW}px`).toBeLessThanOrEqual(0);
    }

    await sheet.getByRole("button", { name: "Tambah jumlah kemasan" }).click();
    await expect(page.locator("#np-packs")).toHaveValue("2");
    await sheet.getByRole("button", { name: "Kurangi jumlah kemasan" }).click();
    await expect(page.locator("#np-packs")).toHaveValue("1");

    // Verify Von Restorff RED invalid Save CTA animates (shake count) & focuses missing field
    const footerSaveBtn = sheet.locator(".new-prod-footer-primary");
    await expect(footerSaveBtn).toHaveClass(/is-invalid-required/);
    await expect(footerSaveBtn).toHaveAttribute("data-save-state", "invalid");
    await expect(footerSaveBtn).toHaveAttribute("data-shake-count", "0");
    await expect(footerSaveBtn).toContainText("Isi Nama Produk");
    await footerSaveBtn.click();
    expect(events.length).toBe(initialCount);
    await expect(footerSaveBtn).toHaveAttribute("data-shake-count", "1");

    const nameInput = page.locator("#np-name");
    await expect(nameInput).toBeFocused();
    const suggestionList = page.getByRole("listbox", { name: "Daftar saran nama produk" });

    // 1. Focus/click while empty -> 0 suggestions
    await nameInput.click();
    await expect(suggestionList).toHaveCount(0);
    await expect(nameInput).toHaveAttribute("aria-expanded", "false");

    // 2. Whitespace-only or unmatched query -> 0 suggestions
    await nameInput.fill("   ");
    await expect(suggestionList).toHaveCount(0);
    await nameInput.fill("ZZZ");
    await expect(suggestionList).toHaveCount(0);

    // When name is filled but selling price still empty -> red Save CTA asks for selling price
    await expect(footerSaveBtn).toHaveClass(/is-invalid-required/);
    await expect(footerSaveBtn).toContainText("Isi Harga Jual");

    // 3. Type "MI" -> 4 matches triggers horizontal swipeable quick-pick strip of pure product names
    const miRenderMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const input = document.querySelector("#np-name") as HTMLInputElement;
          const wrap = document.querySelector(".np-name-combobox-wrap")!;
          const t0 = performance.now();
          const obs = new MutationObserver(() => {
            const list = document.querySelector("#np-name-suggestions-list");
            if (list && list.textContent?.includes("Mie Gemez")) {
              obs.disconnect();
              resolve(performance.now() - t0);
            }
          });
          obs.observe(wrap, { childList: true, subtree: true });
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
          setter.call(input, "MI");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }),
    );
    await expect(suggestionList).toBeVisible();
    expect(miRenderMs).toBeLessThan(400);
    await expect(suggestionList).toHaveClass(/is-horizontal-quickpick/);
    const miTexts = (await suggestionList.getByRole("option").allInnerTexts()).map((t) => t.trim());
    expect(miTexts.sort()).toEqual(["Mie Gemez", "Mie Sedaap", "Mie Sukses", "Milkuat"]);

    // 4. Clearing back to empty -> 0 suggestions immediately
    await nameInput.fill("");
    await expect(suggestionList).toHaveCount(0);

    // 5. Type "PI" -> instant (< 400ms) pure name-only match ("PIA") with ZERO metadata
    const piRenderMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const input = document.querySelector("#np-name") as HTMLInputElement;
          const wrap = document.querySelector(".np-name-combobox-wrap")!;
          const t0 = performance.now();
          const obs = new MutationObserver(() => {
            const list = document.querySelector("#np-name-suggestions-list");
            if (list && list.textContent?.includes("PIA")) {
              obs.disconnect();
              resolve(performance.now() - t0);
            }
          });
          obs.observe(wrap, { childList: true, subtree: true });
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
          setter.call(input, "PI");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }),
    );
    const piaOption = suggestionList.getByRole("option", { name: "PIA", exact: true });
    await expect(piaOption).toBeVisible();
    expect(piRenderMs).toBeLessThan(400);
    await expect(piaOption).toHaveText("PIA");
    expect((await suggestionList.innerText()).trim()).toBe("PIA");

    // Click suggestion -> fills input with "PIA" & prefill price -> Save CTA turns active primary
    await piaOption.click();
    await expect(nameInput).toHaveValue("PIA");
    await expect(suggestionList).toHaveCount(0);
    await expect(footerSaveBtn).not.toHaveClass(/is-invalid-required/);
    await expect(footerSaveBtn).toHaveAttribute("data-save-state", "ready");

    // Submit save in active period (must NOT block across closed periods)
    await page.getByRole("button", { name: /Simpan Batch \(\+20 pcs\)/i }).click();
    await expect(page.getByText("Produk dengan nama tersebut sudah ada.")).toHaveCount(0);

    await expect.poll(() => events.length).toBeGreaterThan(initialCount);
    const closedPeriodEvents = events.filter((e) => e.kind === "period_closed");
    expect(closedPeriodEvents).toHaveLength(2);
  });
});
