import { test, expect } from "@playwright/test";

test.describe("TOKO SAKALA production shell", () => {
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
  });

  test("owner access screen stays within common mobile and tablet widths", async ({ page }, testInfo) => {
    for (const width of [320, 360, 390, 430, 768]) {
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
      await page.screenshot({ path: testInfo.outputPath(`owner-access-${width}.png`), fullPage: true });
    }
  });
});
