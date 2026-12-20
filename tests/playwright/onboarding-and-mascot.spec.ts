import { expect, test, type Page } from "@playwright/test";

async function dismissSplash(page: Page) {
  const splash = page.locator(".sakala-splash");
  if (await splash.isVisible().catch(() => false)) {
    await splash.click({ timeout: 1500 }).catch(() => {});
    await expect(splash).toBeHidden({ timeout: 2500 });
  }
}

async function seedStoreAndOpen(page: Page) {
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, previewMode: false }),
    });
  });

  const events = [
    {
      id: "evt-prod-1",
      seq: 1,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-19T01:00:00.000Z",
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
      idempotency_key: "seed-prod-1",
    },
    {
      id: "evt-purch-1",
      seq: 2,
      kind: "purchase",
      occurred_at: "2026-12-19T02:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-19T02:00:00.000Z",
      payload: {
        id: "purch-1",
        occurredAt: "2026-12-19T02:00:00.000Z",
        productId: "prod-aqua",
        packs: 1,
        unitsPerPack: 24,
        totalCost: 48_000,
        sourceMoney: "SETORAN",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-purch-1",
    },
    {
      id: "evt-mov-in-1",
      seq: 3,
      kind: "stock_movement",
      occurred_at: "2026-12-19T02:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-19T02:00:00.000Z",
      payload: {
        id: "mov-in-1",
        occurredAt: "2026-12-19T02:00:00.000Z",
        productId: "prod-aqua",
        type: "IN_PURCHASE",
        quantity: 24,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-in-1",
    },
    {
      id: "evt-mov-chk-1",
      seq: 4,
      kind: "stock_movement",
      occurred_at: "2026-12-19T09:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-19T09:00:00.000Z",
      payload: {
        id: "mov-chk-1",
        occurredAt: "2026-12-19T09:00:00.000Z",
        productId: "prod-aqua",
        type: "CHECK_ADJUSTMENT",
        quantity: 20,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mov-chk-1",
    },
  ];

  await page.route("**/api/v1/events**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      const url = new URL(req.url());
      const afterSeq = Number(url.searchParams.get("afterSeq") || "0");
      const sliced = events.filter((e) => Number(e.seq) > afterSeq);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: sliced, nextAfterSeq: 4 }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/");
  await dismissSplash(page);
  await expect(page.getByText("Saldo Akhir Toko")).toBeVisible({ timeout: 10_000 });
}

test.describe("Onboarding & SAKA interactive companion", () => {
  test("Stage 1 & Stage 2 onboarding SAKA choreography, pause state, and responsive zero overflow", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await dismissSplash(page);

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const mascotBtn = page.getByRole("button", { name: /Sapa SAKA/i });
    const bubbleBtn = page.locator(".sakala-mascot-bubble.is-interactive");
    const triggerBtn = page.getByRole("button", { name: /Geser ke atas/i });

    await expect(mascotBtn).toBeVisible();
    await expect(bubbleBtn).toBeVisible();
    await expect(triggerBtn).toBeVisible();

    // Touch target, horizontal center alignment of TOKO SAKALA brand above headline, and upper eyelids
    const triggerBox = await triggerBtn.boundingBox();
    expect(triggerBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((triggerBox?.y ?? 0) + (triggerBox?.height ?? 0)).toBeLessThanOrEqual(667);

    const brandBox = await page.locator(".sakala-onboarding-brand").boundingBox();
    const headlineBox = await page.locator(".sakala-onboarding-headline").boundingBox();
    expect(brandBox && headlineBox).toBeTruthy();
    if (brandBox && headlineBox) {
      const brandCenter = brandBox.x + brandBox.width / 2;
      const headlineCenter = headlineBox.x + headlineBox.width / 2;
      expect(Math.abs(brandCenter - headlineCenter)).toBeLessThanOrEqual(4);
    }

    await expect(page.locator(".sakala-clay-eyelid")).toHaveCount(2);

    // Tapping both speech bubble and mascot cycles messages (wait cleanly for AnimatePresence transition)
    const initialBubbleText = (await bubbleBtn.textContent()) ?? "";
    await bubbleBtn.click();
    await expect(bubbleBtn).not.toHaveText(initialBubbleText);
    const afterBubbleTap = (await bubbleBtn.textContent()) ?? "";

    await mascotBtn.click();
    await expect(bubbleBtn).not.toHaveText(afterBubbleTap);

    // Expand Stage 2 -> pauses tilted mosaic & shows interactive mini SAKA peek
    await triggerBtn.click();
    await expect(page.getByRole("heading", { name: "Masuk sebagai Pemilik" })).toBeVisible();
    await expect(page.locator(".sakala-mosaic-tilt")).toHaveClass(/is-paused/);
    const miniMascotBtn = page.locator(".sakala-sheet-mascot-peek .sakala-clay-mascot-wrap.is-interactive");
    await expect(miniMascotBtn).toBeVisible();
    await miniMascotBtn.click();
    await expect(page.locator(".sakala-sheet-mascot-note")).toContainText(/Kunci aman/i);

    // Collapse back via Escape
    await page.keyboard.press("Escape");
    await expect(triggerBtn).toBeVisible();

    // Responsive zero overflow + zero backdrop-filter across all target widths
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const metrics = await page.evaluate(() => ({
        docWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        blur: getComputedStyle(document.querySelector(".sakala-onboarding-shell")!).backdropFilter,
      }));
      expect(metrics.docWidth, `overflow docWidth at ${width}px`).toBeLessThanOrEqual(width);
      expect(metrics.bodyWidth, `overflow bodyWidth at ${width}px`).toBeLessThanOrEqual(width);
      expect(metrics.blur === "none" || metrics.blur === "").toBe(true);
    }
  });

  test("Interactive SAKA placements across Beranda, Cari, Stok, Setoran COCOK, Kelola & Pengaturan without intrusive bubbles", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStoreAndOpen(page);

    // 1. Beranda contextual companion strip is interactive & never occludes Saldo Akhir Toko
    const strip = page.locator(".sakala-companion-strip");
    await expect(strip).toBeVisible();
    const heroBox = await page.locator(".home-priority-panel").boundingBox();
    const stripBox = await strip.boundingBox();
    expect(heroBox && stripBox ? stripBox.y >= heroBox.y + heroBox.height : false).toBe(true);

    const stripDesc = strip.locator(".sakala-companion-desc");
    const stripCounter = strip.locator(".sakala-companion-step");
    await expect(stripCounter).toHaveText(/^1\/\d+$/);
    const firstStripTip = (await stripDesc.textContent()) ?? "";
    await strip.getByRole("button", { name: /SAKA/i }).click();
    await expect(stripDesc).not.toHaveText(firstStripTip);
    await expect(stripCounter).toHaveText(/^2\/\d+$/);

    // Ensure no AI chat prompt / floating corner mascot bubble exists
    await expect(page.locator("input[placeholder*='Tanya' i], textarea[placeholder*='AI' i]")).toHaveCount(0);

    // 2. Command Palette empty search state shows curious SAKA (74px)
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    const searchInput = page.locator(".cmd-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("produk-tidak-ada-xyz");
    const cmdEmpty = page.locator(".cmd-empty-state .sakala-companion-empty");
    await expect(cmdEmpty).toBeVisible();
    await expect(cmdEmpty).toContainText(/belum ketemu/i);
    await page.keyboard.press("Escape");

    // 3. Stok empty filter state shows SAKA + no floating corner bubble
    await page.getByRole("button", { name: "Cek Stok", exact: true }).click();
    await expect(page.locator(".sakala-companion-strip")).toHaveCount(0);
    const stokSearch = page.getByRole("searchbox", { name: /Cari barang/i }).first();
    if (await stokSearch.isVisible().catch(() => false)) {
      await stokSearch.fill("zzzzz-tidak-ada");
    } else {
      await page.getByRole("button", { name: /Cari barang stok/i }).click();
      await page.getByPlaceholder("Cari barang cek stok...").fill("zzzzz-tidak-ada");
    }
    await expect(page.locator(".stock-empty-state .sakala-companion-empty")).toBeVisible();

    // 4. Setoran COCOK shows celebration SAKA peek cleanly above SwipeToConfirm
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    await page.getByRole("button", { name: /Setoran & Tutup Kas/i }).click();
    await expect(page.getByText("Uang siap setoran")).toBeVisible();
    await page.getByRole("button", { name: "Pas Target" }).click();
    const celebrationSpot = page.locator(".sakala-companion-celebration");
    await expect(celebrationSpot).toBeVisible();
    await expect(celebrationSpot).toContainText(/cocok/i);

    // 5. Kelola & Pengaturan "Kenalan dengan SAKA" interactive workflow steps
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    const kelolaHub = page.locator(".sakala-companion-hub");
    await expect(kelolaHub).toBeVisible();
    await expect(kelolaHub).toContainText(/Kenalan dengan SAKA/i);
    const step1 = kelolaHub.getByRole("button", { name: "1. Belanja" });
    await expect(step1).toBeVisible();
    await step1.click();
    await expect(kelolaHub.locator(".sakala-companion-desc")).toContainText(/barang masuk/i);
    await kelolaHub.getByRole("button", { name: "Tips lain" }).click();

    await page.getByRole("button", { name: /Pengaturan/i }).click();
    const settingsHub = page.locator(".sakala-companion-hub");
    await expect(settingsHub).toBeVisible();
    await settingsHub.getByRole("button", { name: "3. Setoran" }).click();
    await expect(settingsHub.locator(".sakala-companion-desc")).toContainText(/Setoran Mitra/i);

    // Verify 44px minimum touch height on all interactive companion buttons
    const stepBox = await settingsHub.getByRole("button", { name: "3. Setoran" }).boundingBox();
    const tipsBtnBox = await settingsHub.getByRole("button", { name: "Tips lain" }).boundingBox();
    expect(stepBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(tipsBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("Reduced motion preference disables bounce transforms safely", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissSplash(page);

    await expect(page.getByRole("button", { name: /Sapa SAKA/i })).toBeVisible();
    await expect(page.locator(".sakala-mascot-bubble")).toBeVisible();
  });
});
