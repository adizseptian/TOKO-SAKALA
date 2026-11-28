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
});
