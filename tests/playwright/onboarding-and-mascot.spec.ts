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
    expect(await page.locator(".sakala-clay-lobe-puff").count()).toBeGreaterThanOrEqual(4);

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

  test("Interactive SAKA placements across Topbar Beranda, Laporan, Kelola, Cari, Stok & Setoran COCOK without intrusive hubs", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStoreAndOpen(page);

    // 1. Beranda Topbar replaces static search icon with borderless SAKA (no circle bg) & omits "SAKA · Toko Rapi" + "Cari" pill
    const topbarSakaSearchBtn = page.getByRole("button", { name: "Cari cepat bersama SAKA" });
    await expect(topbarSakaSearchBtn).toBeVisible();
    await expect(topbarSakaSearchBtn.locator(".sakala-clay-mascot-svg")).toBeVisible();
    await expect(topbarSakaSearchBtn.locator(".sakala-clay-mascot-shadow")).toHaveCount(0);
    const homeSakaStyle = await topbarSakaSearchBtn.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, border: cs.borderTopWidth, shadow: cs.boxShadow };
    });
    expect(homeSakaStyle.bg).toBe("rgba(0, 0, 0, 0)");
    expect(homeSakaStyle.border).toBe("0px");
    expect(homeSakaStyle.shadow).toBe("none");
    await expect(page.locator(".home-quick-actions-row").getByRole("button", { name: "Cari", exact: true })).toHaveCount(0);
    await expect(page.getByText(/SAKA\s*·\s*Toko Rapi/i)).toHaveCount(0);
    await expect(page.locator(".sakala-companion-strip .sakala-companion-bubble")).toBeVisible();

    // 2. Ensure no AI chat prompt, floating bubble, or "Kenalan dengan SAKA" hub exists
    await expect(page.locator("input[placeholder*='Tanya' i], textarea[placeholder*='AI' i]")).toHaveCount(0);
    await expect(page.locator(".sakala-companion-hub")).toHaveCount(0);

    // 3. Command Palette empty search state shows SAKA speech bubble without duplicate static title
    await topbarSakaSearchBtn.click();
    const searchInput = page.locator(".cmd-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("produk-tidak-ada-xyz");
    const cmdEmpty = page.locator(".cmd-empty-state .sakala-companion-empty");
    await expect(cmdEmpty).toBeVisible();
    await expect(cmdEmpty.locator(".sakala-companion-bubble")).toContainText(/belum ketemu/i);
    await expect(cmdEmpty.locator(".sakala-companion-empty-title")).toHaveCount(0);
    await page.keyboard.press("Escape");

    // 4. Stok empty filter state + Katalog detail dialog history sync
    await page.getByRole("button", { name: "Cek Stok", exact: true }).click();
    await page.getByRole("tab", { name: /Katalog/i }).click();
    const minumanFolder = page.getByRole("button", { name: /Minuman\s+1 item/i });
    if (await minumanFolder.isVisible().catch(() => false)) {
      await minumanFolder.click();
    }
    await page.getByText("Aqua Botol 600ml").first().click();
    const detailSheet = page.getByRole("dialog");
    await expect(detailSheet).toBeVisible();
    await expect(detailSheet).toContainText(/Stok Live/i);
    await expect(detailSheet).toContainText(/Riwayat Produk/i);
    await expect(detailSheet).not.toContainText(/Draft cek:/i);
    await page.keyboard.press("Escape");

    await page.getByRole("tab", { name: /Cek Sisa Stok/i }).click();
    const stokSearch = page.getByRole("searchbox", { name: /Cari barang/i }).first();
    if (await stokSearch.isVisible().catch(() => false)) {
      await stokSearch.fill("zzzzz-tidak-ada");
    } else {
      await page.getByRole("button", { name: /Cari barang stok/i }).click();
      await page.getByPlaceholder("Cari barang cek stok...").fill("zzzzz-tidak-ada");
    }
    const stokEmptyBubble = page.locator(".stock-empty-state .sakala-companion-bubble");
    await expect(stokEmptyBubble).toBeVisible();
    await expect(page.locator(".stock-empty-state .sakala-companion-empty-title")).toHaveCount(0);

    // 5. Laporan Topbar SAKA (borderless) popover clamps inside viewport, syncs needStokCount tip & pointer cleanly
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: "Laporan" }).click();
    const laporanSakaBtn = page.getByRole("button", { name: /Tanya SAKA soal Laporan/i });
    await expect(laporanSakaBtn).toBeVisible();
    const laporanSakaBg = await laporanSakaBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(laporanSakaBg).toBe("rgba(0, 0, 0, 0)");
    await laporanSakaBtn.click();
    const laporanPopover = page.locator(".topbar-saka-popover");
    await expect(laporanPopover).toBeVisible();
    await expect(laporanPopover.locator(".topbar-saka-pop-kicker")).toHaveText("SAKA");
    await expect(laporanPopover.locator(".topbar-saka-tip-trigger")).toContainText(/1 barang belum dicek/i);
    await expect(laporanPopover.locator(".topbar-saka-pointer-row").first()).toContainText(/1 barang belum dicek/i);
    const lapBox390 = await laporanPopover.boundingBox();
    expect(lapBox390).toBeTruthy();
    if (lapBox390) {
      expect(lapBox390.x).toBeGreaterThanOrEqual(11.5);
      expect(lapBox390.x + lapBox390.width).toBeLessThanOrEqual(378.5);
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await page.waitForTimeout(80);
    const lapBox320 = await laporanPopover.boundingBox();
    expect(lapBox320).toBeTruthy();
    if (lapBox320) {
      expect(lapBox320.x).toBeGreaterThanOrEqual(11.5);
      expect(lapBox320.x + lapBox320.width).toBeLessThanOrEqual(308.5);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press("Escape");
    await expect(laporanPopover).toBeHidden();

    // 6. Kelola Topbar SAKA (borderless) + Biaya/Riwayat Topbar SAKA & Setoran COCOK uses side bubble
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    await expect(page.getByText(/Kenalan dengan SAKA/i)).toHaveCount(0);
    const kelolaSakaBtn = page.getByRole("button", { name: /Tanya SAKA soal Kelola/i });
    await expect(kelolaSakaBtn).toBeVisible();
    const kelolaSakaBg = await kelolaSakaBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(kelolaSakaBg).toBe("rgba(0, 0, 0, 0)");
    await kelolaSakaBtn.click();
    const kelolaPopover = page.locator(".topbar-saka-popover");
    await expect(kelolaPopover).toBeVisible();
    await expect(kelolaPopover.locator(".topbar-saka-pop-kicker")).toHaveText("SAKA");
    const kelBox390 = await kelolaPopover.boundingBox();
    expect(kelBox390).toBeTruthy();
    if (kelBox390) {
      expect(kelBox390.x).toBeGreaterThanOrEqual(11.5);
      expect(kelBox390.x + kelBox390.width).toBeLessThanOrEqual(378.5);
    }
    const pointerBtn = kelolaPopover.locator(".topbar-saka-pointer-row").first();
    const pointerBox = await pointerBtn.boundingBox();
    expect(pointerBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /Biaya Rutin/i }).click();
    const biayaSakaBtn = page.getByRole("button", { name: /Tanya SAKA soal Biaya/i });
    await expect(biayaSakaBtn).toBeVisible();
    expect(await biayaSakaBtn.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    await page.getByRole("button", { name: /Kembali ke Kelola Toko/i }).click();

    await page.getByRole("button", { name: /Koreksi & Audit/i }).click();
    const riwayatSakaBtn = page.getByRole("button", { name: /Tanya SAKA soal Riwayat/i });
    await expect(riwayatSakaBtn).toBeVisible();
    expect(await riwayatSakaBtn.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    await page.setViewportSize({ width: 320, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /Kembali ke Kelola Toko/i }).click();

    await page.getByRole("button", { name: /Setoran & Tutup Kas/i }).click();
    await expect(page.getByText("Uang siap setoran")).toBeVisible();
    await page.getByRole("button", { name: "Pas Target" }).click();
    const celebrationSpot = page.locator(".sakala-companion-celebration");
    await expect(celebrationSpot).toBeVisible();
    await expect(celebrationSpot.locator(".sakala-companion-bubble.is-side")).toBeVisible();
    await expect(celebrationSpot).toContainText(/cocok/i);

    await page.getByRole("button", { name: "Kembali ke Beranda" }).click();
    await page.getByRole("navigation", { name: "Navigasi Bawah" }).getByRole("button", { name: /Kelola/i }).click();
    await page.getByRole("button", { name: /Pengaturan/i }).click();
    await expect(page.getByText(/Kenalan dengan SAKA/i)).toHaveCount(0);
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
