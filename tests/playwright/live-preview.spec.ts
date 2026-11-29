import { test, expect } from "@playwright/test";

const isLivePreview = Boolean(process.env.TOKO_E2E_BASE_URL);

test.describe("Live TOKO SAKALA Worker Preview — unauthenticated safety", () => {
  test.skip(!isLivePreview, "Runs only when TOKO_E2E_BASE_URL targets the deployed Worker Preview.");

  test("health, Neon readiness, and Preview branch isolation are ready", async ({ request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toMatchObject({
      ok: true,
      service: "toko-sakala-api",
      runtime: "cloudflare-workers",
    });

    const ready = await request.get("/api/ready");
    expect(ready.status()).toBe(200);
    expect(await ready.json()).toMatchObject({
      ok: true,
      service: "toko-sakala-api",
      dependencies: { neon: "connected", schema: "ready" },
    });
  });

  test("does not expose an owner session or ledger without authentication", async ({ request }) => {
    const session = await request.get("/api/auth/session");
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual({ ok: false });

    const ledger = await request.get("/api/v1/events?afterSeq=0&limit=10");
    expect(ledger.status()).toBe(401);
    expect(await ledger.json()).toMatchObject({
      ok: false,
      error: "OWNER_SESSION_REQUIRED",
    });
  });

  test("rejects invalid owner credentials and cross-origin login attempts", async ({ request }) => {
    const invalid = await request.post("/api/auth/session", {
      data: { apiKey: "invalid-preview-test-credential" },
    });
    expect(invalid.status()).toBe(401);
    expect(await invalid.json()).toMatchObject({
      ok: false,
      error: "INVALID_OWNER_CREDENTIALS",
    });

    const unexpectedField = await request.post("/api/auth/session", {
      data: { apiKey: "invalid-preview-test-credential", role: "owner" },
    });
    expect(unexpectedField.status()).toBe(422);
    expect(await unexpectedField.json()).toMatchObject({
      ok: false,
      error: "VALIDATION_FAILED",
    });

    const oversizedKey = await request.post("/api/auth/session", {
      data: { apiKey: "x".repeat(513) },
    });
    expect(oversizedKey.status()).toBe(422);

    const crossOrigin = await request.post("/api/auth/session", {
      headers: { origin: "https://attacker.invalid" },
      data: { apiKey: "invalid-preview-test-credential" },
    });
    expect(crossOrigin.status()).toBe(403);
    expect(await crossOrigin.json()).toMatchObject({
      ok: false,
      error: "ORIGIN_NOT_ALLOWED",
    });
  });

  test("serves the owner login screen without rendering any store transaction data", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
    await expect(page.getByLabel("Kunci akses pemilik")).toHaveAttribute("type", "password");
    await expect(page.getByRole("button", { name: "Masuk ke TOKO SAKALA" })).toBeDisabled();
    await expect(page.getByRole("navigation", { name: "Navigasi Bawah" })).toHaveCount(0);
    await expect(page.getByText("Halo, Juragan")).toHaveCount(0);
    await expect(page.getByText("Aktivitas Kasir Terbaru")).toHaveCount(0);
  });

  test("login screen remains within mobile viewport widths", async ({ page }, testInfo) => {
    for (const width of [320, 360, 390, 430]) {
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
      await page.screenshot({ path: testInfo.outputPath(`preview-owner-access-${width}.png`), fullPage: true });
    }
  });
});
