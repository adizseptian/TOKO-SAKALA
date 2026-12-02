import { test, expect } from "@playwright/test";

test.describe("TOKO SAKALA owner access shell", () => {
  test("shows owner authentication before exposing store data", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
    await expect(page.getByLabel("Kunci akses pemilik")).toBeVisible();
    await expect(page.getByRole("button", { name: "Masuk ke TOKO SAKALA" })).toBeDisabled();
  });

  test("does not expose transaction screens before an owner session exists", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    await expect(page.getByLabel("Kunci akses pemilik")).toHaveAttribute("type", "password");
    await expect(page.getByRole("navigation", { name: "Navigasi Bawah" })).toHaveCount(0);
    await expect(page.getByText("Halo, Juragan")).toHaveCount(0);
    await expect(page.getByText("Aktivitas Kasir Terbaru")).toHaveCount(0);
  });

  test("owner access screen stays within all required responsive widths", async ({ page }, testInfo) => {
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const geometry = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(geometry.document, `document overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(geometry.body, `body overflow at ${width}px`).toBeLessThanOrEqual(width);
      const bounds = await dialog.boundingBox();
      expect(bounds, `dialog missing at ${width}px`).not.toBeNull();
      expect(bounds!.x, `dialog left edge outside viewport at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width, `dialog right edge outside viewport at ${width}px`).toBeLessThanOrEqual(width + 1);
      const input = await page.getByLabel("Kunci akses pemilik").boundingBox();
      const submit = await page.getByRole("button", { name: "Masuk ke TOKO SAKALA" }).boundingBox();
      expect(input?.height ?? 0, "password input touch target").toBeGreaterThanOrEqual(44);
      expect(submit?.height ?? 0, "login button touch target").toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: testInfo.outputPath(`owner-access-${width}.png`), fullPage: true });
    }
  });
});
