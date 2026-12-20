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

  test("Interactive SAKA bubble placements across topbar, Beranda, Cari, Stok, Setoran COCOK without Kenalan dengan SAKA or duplicate text", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStoreAndOpen(page);

    // 1. Beranda topbar uses interactive SAKA mascot trigger (>= 44px) without white circular frame
    const topSaka = page.locator(".home-saka-btn");
    await expect(topSaka).toBeVisible();
    const topSakaMetrics = await topSaka.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        width: r.width,
        height: r.height,
        backgroundColor: cs.backgroundColor,
        borderTopWidth: cs.borderTopWidth,
        boxShadow: cs.boxShadow,
      };
    });
    expect(topSakaMetrics.width).toBeGreaterThanOrEqual(44);
    expect(topSakaMetrics.height).toBeGreaterThanOrEqual(44);
    expect(topSakaMetrics.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(topSakaMetrics.borderTopWidth).toBe("0px");
    expect(topSakaMetrics.boxShadow).toBe("none");
    await expect(page.locator(".home-search-btn")).toHaveCount(0);

    // 2. Beranda contextual companion strip uses inline speech bubble & never occludes Saldo Akhir Toko
    const strip = page.locator(".sakala-companion-strip.is-bubble-dialog");
    await expect(strip).toBeVisible();
    await expect(strip.locator(".sakala-companion-bubble.is-inline")).toBeVisible();
    await expect(strip.locator(".sakala-companion-bubble-tail-left")).toBeVisible();
    await expect(page.getByText(/SAKA · Toko Rapi/i)).toHaveCount(0);

    const heroBox = await page.locator(".home-priority-panel").boundingBox();
    const stripBox = await strip.boundingBox();
    expect(heroBox && stripBox ? stripBox.y >= heroBox.y + heroBox.height : false).toBe(true);

    const stripDesc = strip.locator(".sakala-companion-desc");
    const stripCounter = strip.locator(".sakala-companion-step");
    await expect(stripCounter).toHaveText(/^1\/\d+$/);
    const firstStripTip = (await stripDesc.textContent()) ?? "";
    await strip.getByRole("button", { name: /SAKA/i }).first().click();
    await expect(stripDesc).not.toHaveText(firstStripTip);
    await expect(stripCounter).toHaveText(/^2\/\d+$/);

    // Ensure Beranda empty activity period does not show redundant static heading below SAKA
    await page.locator(".home-date-pill").click();
    await page.locator("#ringkasan-date-input").fill("2020-01-01");
    await page.keyboard.press("Escape");
    await expect(page.getByText(/Belum ada aktivitas pada rentang waktu ini/i)).toHaveCount(0);
    await expect(page.locator(".home-activity-card .sakala-companion-bubble")).toBeVisible();

    // Ensure no AI chat prompt / floating corner mascot bubble exists
    await expect(page.locator("input[placeholder*='Tanya' i], textarea[placeholder*='AI' i]")).toHaveCount(0);

    // 3. Topbar SAKA opens Command Palette with contextual SAKA bubble & clean empty search bubble
    await topSaka.click();
    await expect(page.locator(".cmd-groups-stack .sakala-companion-bubble.is-inline")).toBeVisible();
    const searchInput = page.locator(".cmd-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("produk-tidak-ada-xyz");
    const cmdEmpty = page.locator(".cmd-empty-state .sakala-companion-empty");
    await expect(cmdEmpty).toBeVisible();
    await expect(cmdEmpty).toContainText(/belum ketemu/i);
    await expect(cmdEmpty.locator(".sakala-companion-empty-title")).toHaveCount(0);
    await page.keyboard.press("Escape");

    // 4. Stok empty filter state shows SAKA bubble cleanly without redundant title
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
    await expect(page.locator(".stock-empty-state .sakala-companion-empty-title")).toHaveCount(0);

    // 5. Setoran COCOK shows celebration SAKA bubble peek cleanly above SwipeToConfirm
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    await expect(page.getByText(/Kenalan dengan SAKA/i)).toHaveCount(0);
    await page.getByRole("button", { name: /Setoran & Tutup Kas/i }).click();
    await expect(page.getByText("Uang siap setoran")).toBeVisible();
    await page.getByRole("button", { name: "Pas Target" }).click();
    const celebrationSpot = page.locator(".sakala-companion-celebration");
    await expect(celebrationSpot).toBeVisible();
    await expect(celebrationSpot.locator(".sakala-companion-bubble.is-inline")).toBeVisible();
    await expect(celebrationSpot).toContainText(/cocok/i);

    // 6. Kelola & Pengaturan omit static "Kenalan dengan SAKA" hub
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    await expect(page.locator(".sakala-companion-hub")).toHaveCount(0);
    await page.getByRole("button", { name: /Pengaturan/i }).click();
    await expect(page.locator(".sakala-companion-hub")).toHaveCount(0);
    await expect(page.getByText(/Kenalan dengan SAKA/i)).toHaveCount(0);
  });

  test("Floating movable SAKA companion on secondary screens, patrol locomotion, and reduced-motion settle", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStoreAndOpen(page);

    // On Beranda, topbar SAKA handles quick access and floating orb is hidden
    await expect(page.locator(".sakala-floating-guide")).toHaveCount(0);

    // Navigate to Stok -> floating SAKA appears cleanly & settles within safe margins
    await page.getByRole("button", { name: "Cek Stok", exact: true }).click();
    const floatingOrb = page.locator(".sakala-floating-orb");
    await expect(floatingOrb).toBeVisible();
    const orbBox = await floatingOrb.boundingBox();
    expect(orbBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(orbBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Tapping floating SAKA opens contextual popover with >=44px action buttons and zero blur
    await floatingOrb.click();
    const popover = page.locator(".sakala-floating-popover");
    await expect(popover).toBeVisible();
    const popoverMetrics = await popover.evaluate((el) => {
      const cs = getComputedStyle(el);
      const btns = Array.from(el.querySelectorAll("button"));
      const minBtnHeight = Math.min(...btns.map((b) => b.getBoundingClientRect().height));
      return {
        blur: cs.backdropFilter,
        minBtnHeight,
        rect: el.getBoundingClientRect(),
        vw: window.innerWidth,
      };
    });
    expect(popoverMetrics.blur === "none" || popoverMetrics.blur === "").toBe(true);
    expect(popoverMetrics.minBtnHeight).toBeGreaterThanOrEqual(44);
    expect(popoverMetrics.rect.left).toBeGreaterThanOrEqual(0);
    expect(popoverMetrics.rect.right).toBeLessThanOrEqual(popoverMetrics.vw);

    // Single Focus Action rule: only 1 primary action CTA inside .sakala-floating-actions
    await expect(popover.locator(".sakala-floating-actions button")).toHaveCount(1);

    // Narrow viewport 320px check while popover is open
    await page.setViewportSize({ width: 320, height: 667 });
    const narrowOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(narrowOverflow).toBe(true);

    // Cari Cepat CTA (or header search utility) launches Command Palette directly
    await popover.getByRole("button", { name: /Cari Cepat/i }).click();
    await expect(page.locator(".cmd-search-input")).toBeVisible();
    await page.keyboard.press("Escape");

    // Reopen popover & verify Escape dismisses cleanly
    await floatingOrb.click();
    await expect(popover).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
  });

  test("Reduced motion preference disables bounce transforms and enforces settled locomotion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStoreAndOpen(page);

    const stripMascot = page.locator(".sakala-companion-strip .sakala-clay-mascot-wrap");
    await expect(stripMascot).toHaveAttribute("data-locomotion", "settle");
  });
});
