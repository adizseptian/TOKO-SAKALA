import { expect, test, type Page } from "@playwright/test";

async function openConsistencyStore(page: Page) {
  let currentSeq = 0;
  const events: Array<Record<string, unknown>> = [
    {
      id: "evt-mie",
      seq: ++currentSeq,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-01T01:00:00.000Z",
      payload: {
        id: "prod-mie-sukses",
        name: "Mie Sukses Rendang & Ayam Kecap",
        category: "Makanan",
        unit: "Dus (24 pcs)",
        packSize: 24,
        costPerPack: 144_000,
        sellingPricePerUnit: 7_000,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie",
    },
    {
      id: "evt-archived-gorio",
      seq: ++currentSeq,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-01T01:01:00.000Z",
      payload: {
        id: "prod-gorio-archived",
        name: "Gorio Rio",
        category: "Makanan",
        unit: "Pack (20 pcs)",
        packSize: 20,
        costPerPack: 8_000,
        sellingPricePerUnit: 500,
        icon: "🍪",
        active: false,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-gorio-archived",
    },
    {
      id: "evt-pur-mie",
      seq: ++currentSeq,
      kind: "purchase",
      occurred_at: "2026-12-10T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-10T08:00:00.000Z",
      payload: {
        id: "pur-mie-1",
        productId: "prod-mie-sukses",
        occurredAt: "2026-12-10T08:00:00.000Z",
        packs: 2,
        unitsPerPack: 24,
        totalCost: 288_000,
        sourceMoney: "SETORAN",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-pur-mie-01",
    },
    {
      id: "evt-check-excess",
      seq: ++currentSeq,
      kind: "stock_movement",
      occurred_at: "2026-12-11T10:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-11T10:00:00.000Z",
      payload: {
        id: "mov-mie-excess",
        productId: "prod-mie-sukses",
        occurredAt: "2026-12-11T10:00:00.000Z",
        type: "CHECK_ADJUSTMENT",
        quantity: 60,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-check-excess-01",
    },
    {
      id: "evt-check-final",
      seq: ++currentSeq,
      kind: "stock_movement",
      occurred_at: "2026-12-12T10:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-12T10:00:00.000Z",
      payload: {
        id: "mov-mie-final",
        productId: "prod-mie-sukses",
        occurredAt: "2026-12-12T10:00:00.000Z",
        type: "CHECK_ADJUSTMENT",
        quantity: 48,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-check-final-01",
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
    await route.continue();
  });

  await page.goto("/");
  const splash = page.locator(".sakala-splash");
  if (await splash.isVisible().catch(() => false)) {
    await splash.click({ timeout: 1500 }).catch(() => {});
  }
  await expect(page.getByRole("heading", { name: "Toko Sakala" })).toBeVisible({ timeout: 10000 });
}

test.describe("Data Consistency & Responsive TemporalHeadlineBar", () => {
  test("matches active Katalog counts, excludes archived zero-sales products, and prevents phantom Mie sales", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openConsistencyStore(page);

    // Go to Stok tab -> header and tab must both reflect 1 active product (not 2)
    await page.getByRole("button", { name: "Stok", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Katalog (1)" })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Katalog \(1\)/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Ringkasan stok toko" })).toBeVisible();

    // Go to Laporan -> Penjualan Kotor must be removed, and Omzet Bersih breakdown must show no phantom Mie sales
    await page.getByRole("button", { name: "Laporan", exact: true }).click();
    await page.getByRole("button", { name: "Bulan", exact: true }).click();
    await expect(page.locator(".laporan-row-btn", { hasText: "Penjualan Kotor" })).toHaveCount(0);

    await page.getByRole("button", { name: /1\. Omzet & Saldo/i }).click();
    const omzetRow = page.locator(".laporan-row-btn", { hasText: "Omzet Bersih" });
    await expect(omzetRow).toContainText(/Rp\s*0/);
    await omzetRow.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Lihat rincian barang (1 item)")).toBeVisible();
    await dialog.getByRole("button", { name: /Lihat rincian barang/ }).click();
    await expect(dialog.getByText("Mie Sukses Rendang & Ayam Kecap", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Gorio Rio")).toHaveCount(0);
  });

  test("keeps TemporalHeadlineBar date readable and zero horizontal overflow across 320px-1440px in RIWAYAT mode", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openConsistencyStore(page);
    await page.getByRole("button", { name: "Stok", exact: true }).click();

    // Switch into RIWAYAT mode by shifting backward 1 day
    await page.getByRole("button", { name: "Mundur 1 hari" }).click();
    await expect(page.locator(".temporal-headline-bar.is-history")).toBeVisible();

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });

      const metrics = await page.evaluate(() => {
        const bar = document.querySelector(".temporal-headline-bar.is-history");
        const dateEl = bar?.querySelector(".temporal-date-text") as HTMLElement | null;
        const triggerBtn = bar?.querySelector(".temporal-date-trigger") as HTMLElement | null;
        const prevBtn = bar?.querySelector(".temporal-nav-btn") as HTMLElement | null;
        const liveBtn = bar?.querySelector(".temporal-reset-live-btn") as HTMLElement | null;
        const dateRect = dateEl?.getBoundingClientRect();
        const triggerRect = triggerBtn?.getBoundingClientRect();
        const prevRect = prevBtn?.getBoundingClientRect();
        const liveRect = liveBtn?.getBoundingClientRect();

        return {
          docOverflow: document.documentElement.scrollWidth,
          dateWidth: dateRect?.width ?? 0,
          dateText: dateEl?.textContent?.trim() ?? "",
          triggerHeight: triggerRect?.height ?? 0,
          prevWidth: prevRect?.width ?? 0,
          prevHeight: prevRect?.height ?? 0,
          liveWidth: liveRect?.width ?? 0,
          liveHeight: liveRect?.height ?? 0,
          backdropFilter: bar ? getComputedStyle(bar).backdropFilter : "",
        };
      });

      expect(metrics.docOverflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(metrics.dateText.length, `date text present at ${width}px`).toBeGreaterThan(4);
      expect(metrics.dateWidth, `date text visible width > 40px at ${width}px`).toBeGreaterThan(40);
      expect(metrics.triggerHeight, `date trigger touch target >= 44px at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.prevWidth, `nav button touch width >= 44px at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.prevHeight, `nav button touch height >= 44px at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.liveWidth, `live reset button stays compact pill at ${width}px`).toBeLessThanOrEqual(116);
      expect(metrics.liveHeight, `live reset button touch height >= 44px at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.backdropFilter === "none" || metrics.backdropFilter === "").toBe(true);
    }
  });
});
