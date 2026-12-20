import { test, expect } from "@playwright/test";

test.describe("TOKO SAKALA owner access shell", () => {
  test("shows tilted bento onboarding and expands into owner authentication", async ({ page }) => {
    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    const trigger = page.getByRole("button", { name: /Geser ke atas/i });
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-controls", /.+/);
    await trigger.click();

    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
    await expect(page.locator(".sakala-onboarding-sheet").getByText(/tiap hari|lebih rapi|dari HP-mu|tanpa ribet/i)).toHaveCount(0);
    await expect(page.locator(".sakala-onboarding-peek")).toHaveCount(0);
    const keyInput = page.getByLabel("Kunci akses pemilik");
    await expect(keyInput).toBeVisible();
    await expect(keyInput).toHaveAttribute("type", "password");
    const inputFontSize = await keyInput.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(inputFontSize).toBeGreaterThanOrEqual(16);

    const toggleBtn = page.getByRole("button", { name: "Tampilkan kunci akses" });
    await expect(toggleBtn).toBeVisible();
    const toggleBox = await toggleBtn.boundingBox();
    expect(toggleBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await toggleBtn.click();
    await expect(keyInput).toHaveAttribute("type", "text");
    await expect(page.getByRole("button", { name: "Sembunyikan kunci akses" })).toBeVisible();

    await expect(page.getByRole("button", { name: "Masuk ke TOKO SAKALA" })).toBeDisabled();

    // Pressing Escape collapses the sheet cleanly back to the peek prompt and resets key visibility
    await page.keyboard.press("Escape");
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.getByLabel("Kunci akses pemilik")).toHaveAttribute("type", "password");
  });

  test("does not expose transaction screens before an owner session exists", async ({ page }) => {
    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    await page.getByRole("button", { name: /Geser ke atas/i }).click();

    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
    await expect(page.getByLabel("Kunci akses pemilik")).toHaveAttribute("type", "password");
    await expect(page.getByRole("navigation", { name: "Navigasi Bawah" })).toHaveCount(0);
    await expect(page.getByText("Halo, Juragan")).toHaveCount(0);
    await expect(page.getByText("Aktivitas Kasir Terbaru")).toHaveCount(0);
  });

  test("onboarding peek and owner access sheet stay within all required responsive widths", async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      const splash = page.locator(".sakala-splash");
      if (await splash.isVisible().catch(() => false)) {
        await splash.click({ timeout: 1500 }).catch(() => {});
        await expect(splash).toBeHidden({ timeout: 2000 });
      }

      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();

      const trigger = page.getByRole("button", { name: /Geser ke atas/i });
      await expect(trigger).toBeVisible();
      const mascotSvg = page.locator(".sakala-clay-mascot-svg");
      await expect(mascotSvg).toBeVisible();
      const mascotBox = await mascotSvg.boundingBox();
      expect(mascotBox?.width ?? 0, `SAKA mascot width at ${width}px`).toBeGreaterThanOrEqual(150);
      await expect(page.locator(".sakala-mascot-bubble")).toBeVisible();
      await expect(page.locator(".sakala-mascot-bubble")).toContainText(/SAKA|ringan|rapi|pelan/i);
      await expect(page.getByText(/Kelola stok barang/i)).toHaveCount(0);
      await expect(page.locator(".sakala-onboarding-bloom")).toBeAttached();
      await expect(page.locator(".sakala-mosaic-stage")).toBeAttached();
      if (width === 390) {
        await expect(page.locator(".sakala-mascot-bubble")).toContainText("Aku SAKA, akan bantu kamu");
        await page.getByRole("button", { name: /Sapa SAKA/i }).click();
        await expect(page.locator(".sakala-mascot-bubble")).not.toContainText("Aku SAKA, akan bantu kamu");
      }
      const triggerBox = await trigger.boundingBox();
      expect(triggerBox?.height ?? 0, `trigger min touch height at ${width}px`).toBeGreaterThanOrEqual(44);

      const peekOverflow = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        backdropFilter: getComputedStyle(document.querySelector(".sakala-onboarding-shell")!).backdropFilter,
        mosaicOpacity: parseFloat(getComputedStyle(document.querySelector(".sakala-mosaic-stage")!).opacity),
      }));
      expect(peekOverflow.document, `peek document overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(peekOverflow.body, `peek body overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(peekOverflow.backdropFilter === "none" || peekOverflow.backdropFilter === "").toBe(true);
      expect(peekOverflow.mosaicOpacity).toBeGreaterThan(0.1);
      expect(peekOverflow.mosaicOpacity).toBeLessThanOrEqual(0.4);
      await page.screenshot({
        path: testInfo.outputPath(`onboarding-peek-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });

      await trigger.click();

      const sheet = page.locator(".sakala-onboarding-sheet");
      await expect(sheet).toBeVisible();
      const sheetBounds = await sheet.boundingBox();
      expect(sheetBounds, `sheet missing at ${width}px`).not.toBeNull();
      expect(sheetBounds!.x, `sheet left edge outside viewport at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(sheetBounds!.x + sheetBounds!.width, `sheet right edge outside viewport at ${width}px`).toBeLessThanOrEqual(width + 1);

      const input = await page.getByLabel("Kunci akses pemilik").boundingBox();
      const submit = await page.getByRole("button", { name: "Masuk ke TOKO SAKALA" }).boundingBox();
      const collapse = await page.getByRole("button", { name: "Tutup panel masuk" }).boundingBox();
      expect(input?.height ?? 0, "password input touch target").toBeGreaterThanOrEqual(44);
      expect(submit?.height ?? 0, "login button touch target").toBeGreaterThanOrEqual(44);
      expect(collapse?.height ?? 0, "collapse button touch target").toBeGreaterThanOrEqual(44);
      await page.screenshot({
        path: testInfo.outputPath(`owner-access-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
  });

  test("renders unified minimal aura splash and clean infinite bento without lingering brand text", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.locator("#sakala-boot-splash")).toHaveCount(0);
    const splash = page.locator(".sakala-splash");
    await expect(splash).toBeVisible();
    await expect(splash.locator("pattern")).toHaveCount(0);
    await expect(splash.locator(".sakala-splash-aura")).toBeVisible();
    await expect(splash.locator(".sakala-splash-ring")).toBeVisible();
    await expect(splash.locator(".sakala-splash-track")).toBeVisible();
    await expect(splash.locator(".sakala-splash-crest")).toBeVisible();

    const backdropFilter = await splash.evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(backdropFilter === "none" || backdropFilter === "").toBe(true);

    // Tap/click anywhere dismisses splash cleanly into unified bento onboarding
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }
    await expect(splash).toBeHidden({ timeout: 2000 });
    await expect(page.getByRole("button", { name: /Geser ke atas/i })).toBeVisible();

    // Mosaic tiles stay clean without leftover TOKO SAKALA brand text
    await expect(page.locator(".sakala-mosaic-stage").getByText("TOKO SAKALA")).toHaveCount(0);
  });

  test("renders seamless Beranda loading skeleton across responsive widths before live data reveals", async ({ page }) => {
    test.setTimeout(60_000);
    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, previewMode: false }),
      });
    });

    let releaseApp!: () => void;
    const appGate = new Promise<void>((resolve) => {
      releaseApp = resolve;
    });
    await page.route(/\/src\/App\.tsx/, async (route) => {
      await appGate;
      await route.continue();
    });

    let releaseEvents!: () => void;
    let eventsGate = new Promise<void>((resolve) => {
      releaseEvents = resolve;
    });

    await page.route("**/api/v1/events**", async (route) => {
      await eventsGate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], nextAfterSeq: 0 }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
      await expect(splash).toBeHidden({ timeout: 2000 });
    }

    const skeleton = page.locator(".sakala-beranda-skeleton");
    await expect(skeleton).toBeVisible({ timeout: 8000 });
    await expect(skeleton.locator(".sakala-beranda-sk-actions-right .sakala-beranda-sk-bell")).toHaveCount(2);
    releaseApp();

    await expect(skeleton.locator(".sakala-beranda-sk-hero")).toBeVisible();
    await expect(skeleton.locator(".sakala-beranda-sk-action-pill")).toHaveCount(3);
    await expect(skeleton.locator(".sakala-beranda-sk-bento-card")).toHaveCount(4);
    await expect(skeleton.locator(".sakala-beranda-sk-activity-card")).toBeVisible();

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const layoutMetrics = await page.evaluate(() => ({
        docWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        backdropFilter: getComputedStyle(document.querySelector(".sakala-beranda-skeleton")!).backdropFilter,
      }));
      expect(layoutMetrics.docWidth, `skeleton doc overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(layoutMetrics.bodyWidth, `skeleton body overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(layoutMetrics.backdropFilter === "none" || layoutMetrics.backdropFilter === "").toBe(true);
    }

    releaseEvents();
    await expect(page.getByText("Saldo Akhir Toko")).toBeVisible({ timeout: 10000 });
    await expect(skeleton).toBeHidden({ timeout: 5000 });
    eventsGate = Promise.resolve();
  });

  test("recovers automatically from transient App.tsx dynamic import failures without uncaught errors", async ({ page }) => {
    const uncaughtErrors: string[] = [];
    page.on("pageerror", (err) => {
      if (!err.message.includes("WebSocket")) {
        uncaughtErrors.push(err.message);
      }
    });

    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, previewMode: false }),
      });
    });

    await page.route("**/api/v1/events**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], nextAfterSeq: 0 }),
      });
    });

    let appFetchAttempts = 0;
    await page.route(/\/src\/App\.tsx/, async (route) => {
      appFetchAttempts += 1;
      if (appFetchAttempts === 1) {
        await route.abort("failed");
        return;
      }
      await route.continue();
    });

    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    await expect(page.getByText("Saldo Akhir Toko")).toBeVisible({ timeout: 10000 });
    expect(appFetchAttempts).toBeGreaterThanOrEqual(2);
    expect(uncaughtErrors).toEqual([]);
  });

  test("renders recovery UI without console error logs when all App.tsx retries fail, then recovers on manual retry", async ({ page }) => {
    const unexpectedErrors: string[] = [];
    page.on("pageerror", (err) => {
      if (!err.message.includes("WebSocket")) unexpectedErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("AuthenticatedAppErrorBoundary")) {
        unexpectedErrors.push(msg.text());
      }
    });

    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, previewMode: false }),
      });
    });

    await page.route("**/api/v1/events**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], nextAfterSeq: 0 }),
      });
    });

    let blockApp = true;
    await page.route(/\/src\/App\.tsx/, async (route) => {
      if (blockApp) {
        await route.abort("failed");
        return;
      }
      await route.continue();
    });

    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    await expect(page.getByRole("heading", { name: "Gagal memuat ruang toko" })).toBeVisible({ timeout: 12000 });
    await expect(page.locator(".sakala-companion-recovery .sakala-clay-mascot-wrap.is-calm")).toBeVisible();
    await expect(page.getByText("Tenang, catatan toko tetap aman. Muat ulang sebentar ya.")).toBeVisible();
    expect(unexpectedErrors).toEqual([]);

    blockApp = false;
    await page.getByRole("button", { name: "Coba Muat Ulang Komponen" }).click();
    await expect(page.getByText("Saldo Akhir Toko")).toBeVisible({ timeout: 10000 });
    expect(unexpectedErrors).toEqual([]);
  });

  test("sticky mobile header stays pinned on scroll, omits blur, keeps 44px targets, and fits 320-1440px viewports", async ({ page }) => {
    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, previewMode: false }),
      });
    });

    await page.route("**/api/v1/events**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], nextAfterSeq: 0 }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    const homeHeader = page.locator(".home-greeting-bar");
    await expect(homeHeader).toBeVisible({ timeout: 10000 });
    await expect(homeHeader).toHaveAttribute("data-scrolled", "false");

    const homeHeaderMetrics = await page.evaluate(() => {
      const header = document.querySelector(".home-greeting-bar")!;
      const avatar = document.querySelector(".home-greeting-avatar")!;
      const searchBtn = document.querySelector(".home-search-btn")!;
      const bell = document.querySelector(".home-bell-btn")!;
      const hairlineCount = document.querySelectorAll(".scroll-progress-hairline").length;
      const liveRegion = header.querySelector('[role="status"][aria-live="polite"]');
      const greetingEl = document.querySelector(".home-greeting-sub.is-greeting")!;
      const contextEl = document.querySelector(".home-greeting-sub.is-context")!;
      const hs = getComputedStyle(header);
      const ab = avatar.getBoundingClientRect();
      const sb = searchBtn.getBoundingClientRect();
      const bb = bell.getBoundingClientRect();
      return {
        position: hs.position,
        backdropFilter: hs.backdropFilter,
        minHeight: header.getBoundingClientRect().height,
        avatarMin: Math.min(ab.width, ab.height),
        avatarLabel: avatar.getAttribute("aria-label") || "",
        searchMin: Math.min(sb.width, sb.height),
        bellMin: Math.min(bb.width, bb.height),
        bellLabel: bell.getAttribute("aria-label") || "",
        hairlineCount,
        hasLiveStatus: Boolean(liveRegion),
        greetingOpacity: parseFloat(getComputedStyle(greetingEl).opacity),
        contextOpacity: parseFloat(getComputedStyle(contextEl).opacity),
        contextText: contextEl.textContent || "",
      };
    });

    expect(homeHeaderMetrics.position).toBe("sticky");
    expect(homeHeaderMetrics.backdropFilter === "none" || homeHeaderMetrics.backdropFilter === "").toBe(true);
    expect(homeHeaderMetrics.minHeight).toBeGreaterThanOrEqual(64);
    expect(homeHeaderMetrics.avatarMin).toBeGreaterThanOrEqual(44);
    expect(homeHeaderMetrics.avatarLabel).toContain("Pengaturan dan profil toko");
    expect(homeHeaderMetrics.searchMin).toBeGreaterThanOrEqual(44);
    expect(homeHeaderMetrics.bellMin).toBeGreaterThanOrEqual(44);
    expect(homeHeaderMetrics.bellLabel).toContain("Pengingat dan status kas");
    expect(homeHeaderMetrics.hairlineCount).toBe(0);
    expect(homeHeaderMetrics.hasLiveStatus).toBe(true);
    expect(homeHeaderMetrics.greetingOpacity).toBe(1);
    expect(homeHeaderMetrics.contextOpacity).toBe(0);
    expect(homeHeaderMetrics.contextText).toMatch(/^Ringkasan · Hari \(/);

    // Scroll window down and confirm header stays pinned near top, swaps to context, and keeps height constant
    await page.evaluate(() => window.scrollTo(0, 180));
    await expect(homeHeader).toHaveAttribute("data-scrolled", "true");
    await page.waitForTimeout(220);
    const scrolledMetrics = await page.evaluate(() => {
      const header = document.querySelector(".home-greeting-bar")!;
      const greetingEl = document.querySelector(".home-greeting-sub.is-greeting")!;
      const contextEl = document.querySelector(".home-greeting-sub.is-context")!;
      return {
        top: header.getBoundingClientRect().top,
        height: header.getBoundingClientRect().height,
        greetingOpacity: parseFloat(getComputedStyle(greetingEl).opacity),
        contextOpacity: parseFloat(getComputedStyle(contextEl).opacity),
      };
    });
    expect(scrolledMetrics.top).toBeGreaterThanOrEqual(0);
    expect(scrolledMetrics.top).toBeLessThanOrEqual(2);
    expect(Math.abs(scrolledMetrics.height - homeHeaderMetrics.minHeight)).toBeLessThanOrEqual(1);
    expect(scrolledMetrics.greetingOpacity).toBe(0);
    expect(scrolledMetrics.contextOpacity).toBe(1);

    // Quick Search button in header opens Cari sheet even while scrolled
    await page.getByRole("button", { name: "Cari cepat" }).click();
    await expect(page.getByRole("heading", { name: "Cari", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Tutup Cari", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cari", exact: true })).toBeHidden({ timeout: 3000 });

    // Tap-to-Top on header title restores scrollY to top
    await page.locator(".home-greeting-name").click();
    await expect(homeHeader).toHaveAttribute("data-scrolled", "false", { timeout: 3000 });
    const resetScrollY = await page.evaluate(() => window.scrollY);
    expect(resetScrollY).toBeLessThanOrEqual(8);

    // Confirm Beranda header fits cleanly at 320px without horizontal overflow
    await page.setViewportSize({ width: 320, height: 844 });
    const homeOverflow320 = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(homeOverflow320).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 390, height: 844 });

    // Navigate to Stok and verify scroll context subtitle, constant header height, uniform pill radius, >=44px targets, and zero overflow
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: "Stok", exact: true }).click();
    const stokHeader = page.locator(".screen-header-row");
    await expect(stokHeader).toBeVisible();
    const stokInitHeight = await stokHeader.evaluate((el) => el.getBoundingClientRect().height);
    const hasScrollableStok = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 120);
    if (hasScrollableStok) {
      await page.evaluate(() => window.scrollTo(0, 160));
      await expect(stokHeader).toHaveAttribute("data-scrolled", "true");
      await page.waitForTimeout(200);
      const stokScrollMetrics = await stokHeader.evaluate((el) => {
        const sub = el.querySelector(".screen-header-sub")!;
        return {
          height: el.getBoundingClientRect().height,
          subOpacity: parseFloat(getComputedStyle(sub).opacity),
          subText: sub.textContent || "",
        };
      });
      expect(Math.abs(stokScrollMetrics.height - stokInitHeight)).toBeLessThanOrEqual(1);
      expect(stokScrollMetrics.subOpacity).toBe(1);
      expect(stokScrollMetrics.subText).toContain("Tab Katalog");
      await page.evaluate(() => window.scrollTo(0, 0));
    }

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const stokMetrics = await page.evaluate(() => {
        const primaryPill = document.querySelector(".stok-pill-primary")!;
        const dangerPill = document.querySelector(".stok-pill-danger")!;
        const dangerLabel = dangerPill.querySelector("span")!;
        const ps = getComputedStyle(primaryPill);
        const ds = getComputedStyle(dangerPill);
        const pb = primaryPill.getBoundingClientRect();
        const db = dangerPill.getBoundingClientRect();
        return {
          docWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          primaryRadius: parseFloat(ps.borderTopLeftRadius),
          dangerRadius: parseFloat(ds.borderTopLeftRadius),
          primaryHeight: pb.height,
          dangerHeight: db.height,
          dangerWidth: db.width,
          dangerLabelDisplay: getComputedStyle(dangerLabel).display,
        };
      });
      expect(stokMetrics.docWidth, `doc overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(stokMetrics.bodyWidth, `body overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(stokMetrics.primaryRadius).toBeGreaterThanOrEqual(999);
      expect(stokMetrics.dangerRadius).toBeGreaterThanOrEqual(999);
      expect(stokMetrics.primaryHeight).toBeGreaterThanOrEqual(44);
      expect(stokMetrics.dangerHeight).toBeGreaterThanOrEqual(44);
      if (width <= 359) {
        expect(stokMetrics.dangerLabelDisplay).toBe("none");
        expect(stokMetrics.dangerWidth).toBeLessThanOrEqual(46);
      } else {
        expect(stokMetrics.dangerLabelDisplay).not.toBe("none");
      }
    }
  });
});

