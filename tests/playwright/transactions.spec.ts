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
      const triggerBox = await trigger.boundingBox();
      expect(triggerBox?.height ?? 0, `trigger min touch height at ${width}px`).toBeGreaterThanOrEqual(44);

      const peekOverflow = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        backdropFilter: getComputedStyle(document.querySelector(".sakala-onboarding-shell")!).backdropFilter,
      }));
      expect(peekOverflow.document, `peek document overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(peekOverflow.body, `peek body overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(peekOverflow.backdropFilter === "none" || peekOverflow.backdropFilter === "").toBe(true);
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

    const splash = page.locator(".sakala-splash");
    await expect(splash).toBeVisible();
    await expect(splash.locator("pattern")).toHaveCount(0);
    await expect(splash.locator(".sakala-splash-aura")).toBeVisible();
    await expect(splash.locator(".sakala-splash-crest")).toBeVisible();

    const backdropFilter = await splash.evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(backdropFilter === "none" || backdropFilter === "").toBe(true);

    // Tap/click anywhere dismisses splash cleanly into unified bento onboarding
    await splash.click();
    await expect(splash).toBeHidden({ timeout: 2000 });
    await expect(page.getByRole("button", { name: /Geser ke atas/i })).toBeVisible();

    // Mosaic tiles stay clean without leftover TOKO SAKALA brand text
    await expect(page.locator(".sakala-mosaic-stage").getByText("TOKO SAKALA")).toHaveCount(0);
  });
});
