import { expect, test, type Page } from "@playwright/test";

async function openAuthenticatedStore(page: Page, failWrites = false) {
  let currentSeq = 1;
  const events: Array<Record<string, unknown>> = [
    {
      id: "evt-seed-indomie",
      seq: 1,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-01T01:00:00.000Z",
      payload: {
        id: "prod-indomie",
        name: "Indomie Goreng",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 110_000,
        sellingPricePerUnit: 3_500,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-indomie",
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

    if (req.method() === "POST") {
      if (failWrites) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Server gagal mencatat transaksi" }),
        });
        return;
      }

      const body = req.postDataJSON() as {
        events?: Array<{
          id: string;
          kind: string;
          occurredAt: string | null;
          occurredPrecision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
          idempotencyKey: string;
          payload: Record<string, unknown>;
        }>;
      };
      const inserted = (body.events ?? []).map((ev) => {
        currentSeq += 1;
        const row = {
          id: ev.id,
          seq: currentSeq,
          kind: ev.kind,
          occurred_at: ev.occurredAt,
          occurred_precision: ev.occurredPrecision,
          recorded_at: new Date().toISOString(),
          payload: ev.payload,
          supersedes_event_id: null,
          idempotency_key: ev.idempotencyKey,
        };
        events.push(row);
        return row;
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: inserted, duplicate: false, lastSeq: currentSeq }),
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

test.describe("Max-spec SakalaToast and Date input geometry", () => {
  test("renders #catat-sheet-date without clipping year digits across 320px-1440px viewports", async ({ page }) => {
    await openAuthenticatedStore(page);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });

      await page.getByRole("button", { name: "Biaya", exact: true }).click();

      const dateInput = page.locator("#catat-sheet-date");
      await expect(dateInput).toBeVisible();

      const metrics = await dateInput.evaluate((el) => {
        const input = el as HTMLInputElement;
        const style = getComputedStyle(input);
        const rect = input.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          left: rect.left,
          right: rect.right,
          scrollWidth: input.scrollWidth,
          clientWidth: input.clientWidth,
          fontSize: parseFloat(style.fontSize),
          docOverflow: document.documentElement.scrollWidth,
        };
      });

      expect(metrics.docOverflow, `document overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(metrics.left, `date input left edge at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(metrics.right, `date input right edge at ${width}px`).toBeLessThanOrEqual(width + 1);
      expect(metrics.height, `date input min touch height at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.fontSize, `date input fontSize <= 16px at ${width}px`).toBeLessThanOrEqual(16);
      expect(metrics.fontSize, `date input fontSize >= 12px at ${width}px`).toBeGreaterThanOrEqual(12);
      expect(metrics.scrollWidth, `date input content overflow at ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 2);
      expect(metrics.width, `date input width roomy enough for dd/mm/yyyy at ${width}px`).toBeGreaterThanOrEqual(
        width === 360 ? 160 : 180
      );

      await page.keyboard.press("Escape");
      await expect(dateInput).toBeHidden();
    }
  });

  test("renders success SakalaToast on 320px phone with safe width, no blur, close button, and dismisses", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => {
      if (err.message.includes("WebSocket") || err.message.includes("websocket")) return;
      pageErrors.push(err.message);
    });
    await page.setViewportSize({ width: 320, height: 844 });
    await openAuthenticatedStore(page);

    await page.getByRole("button", { name: "Biaya", exact: true }).click();
    await page.getByRole("textbox", { name: "Nominal transaksi" }).fill("22000");
    await page.getByRole("button", { name: "Gas Elpiji" }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();

    const toastEl = page.locator("[data-sonner-toast].sakala-toast").first();
    await expect(toastEl).toBeVisible({ timeout: 5000 });
    await expect(toastEl).toHaveAttribute("data-mounted", "true");
    await page.waitForTimeout(350);
    expect(pageErrors, "uncaught runtime errors during save/sync").toEqual([]);

    const toastGeometry = await toastEl.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const closeBtn = el.querySelector("[data-close-button].sakala-toast-close");
      const closeRect = closeBtn?.getBoundingClientRect();
      const contentEl = el.querySelector("[data-content].sakala-toast-content");
      const progressStyle = contentEl ? getComputedStyle(contentEl, "::after") : null;
      const glyph = el.querySelector(".sakala-toast-glyph");
      return {
        x: rect.x,
        right: rect.right,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        backdropFilter: style.backdropFilter,
        boxShadow: style.boxShadow,
        ttlVar: (el as HTMLElement).style.getPropertyValue("--sakala-toast-ttl").trim(),
        progressAnimation: progressStyle?.animationName ?? "",
        hasGlyph: Boolean(glyph),
        dataType: el.getAttribute("data-type"),
        closeWidth: closeRect?.width ?? 0,
        closeHeight: closeRect?.height ?? 0,
      };
    });

    expect(toastGeometry.dataType).toBe("success");
    expect(toastGeometry.x).toBeGreaterThanOrEqual(8);
    expect(toastGeometry.right).toBeLessThanOrEqual(320 - 8);
    expect(toastGeometry.y).toBeGreaterThanOrEqual(8);
    expect(toastGeometry.height).toBeGreaterThanOrEqual(56);
    expect(toastGeometry.backdropFilter === "none" || toastGeometry.backdropFilter === "").toBe(true);
    expect(toastGeometry.boxShadow).toContain("inset");
    expect(toastGeometry.ttlVar).toBe("2800ms");
    expect(toastGeometry.progressAnimation).toContain("sakalaToastCountdown");
    expect(toastGeometry.hasGlyph).toBe(true);
    expect(toastGeometry.closeWidth).toBeGreaterThanOrEqual(30);
    expect(toastGeometry.closeHeight).toBeGreaterThanOrEqual(30);

    await toastEl.locator("[data-close-button].sakala-toast-close").click();
    await expect(toastEl).toBeHidden({ timeout: 2500 });
  });

  test("renders warning SakalaToast and honors prefers-reduced-motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openAuthenticatedStore(page, true);

    await page.getByRole("button", { name: "Biaya", exact: true }).click();
    await page.getByRole("textbox", { name: "Nominal transaksi" }).fill("15000");
    await page.getByRole("button", { name: "Kantong Plastik" }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();

    const toastEl = page.locator("[data-sonner-toast].sakala-toast").first();
    await expect(toastEl).toBeVisible({ timeout: 5000 });
    const meta = await toastEl.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const contentEl = el.querySelector("[data-content].sakala-toast-content");
      const progressStyle = contentEl ? getComputedStyle(contentEl, "::after") : null;
      return {
        dataType: el.getAttribute("data-type"),
        transitionProperty: getComputedStyle(el).transitionProperty,
        progressAnimation: progressStyle?.animationName ?? "",
        x: rect.x,
        right: rect.right,
      };
    });
    expect(meta.dataType).toBe("warning");
    expect(meta.transitionProperty).toBe("opacity");
    expect(meta.progressAnimation).toBe("none");
    expect(meta.x).toBeGreaterThanOrEqual(8);
    expect(meta.right).toBeLessThanOrEqual(390 - 8);
  });

  test("dismissing a toast above an open bottom sheet preserves the sheet and Obsidian styling holds", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAuthenticatedStore(page, true);

    await page.getByRole("button", { name: "Biaya", exact: true }).click();
    const dateInput = page.locator("#catat-sheet-date");
    await expect(dateInput).toBeVisible();

    await page.getByRole("textbox", { name: "Nominal transaksi" }).fill("20000");
    await page.getByRole("button", { name: "Es Batu" }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();

    const toastEl = page.locator("[data-sonner-toast].sakala-toast[data-type='warning']").first();
    await expect(toastEl).toBeVisible({ timeout: 5000 });

    // Dismissing toast over Vaul overlay must NOT dismiss the open drawer
    await toastEl.locator("[data-close-button].sakala-toast-close").click();
    await expect(toastEl).toBeHidden({ timeout: 2500 });
    await expect(dateInput).toBeVisible();

    // Verify Obsidian theme semantic jewel token overrides apply cleanly
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "obsidian"));
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    const warnObsidian = page.locator("[data-sonner-toast].sakala-toast[data-type='warning']").first();
    await expect(warnObsidian).toBeVisible({ timeout: 5000 });
    const obsidianMeta = await warnObsidian.evaluate((el) => {
      const iconEl = el.querySelector("[data-icon].sakala-toast-icon");
      return {
        iconColor: iconEl ? getComputedStyle(iconEl).color : "",
        titleColor: getComputedStyle(el.querySelector("[data-title]")!).color,
      };
    });
    expect(obsidianMeta.iconColor).toBe("rgb(252, 211, 77)");
    expect(obsidianMeta.titleColor).toBe("rgb(248, 250, 252)");
  });

  test("supports BELANJA compact 1-screen flow, session draft protection, 1-col meta-pair, and consolidated CatatScreen", async ({ page }) => {
    await openAuthenticatedStore(page);

    for (const width of [320, 390, 520]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole("button", { name: "Catat", exact: true }).click();

      const selectedCard = page.locator(".catat-selected-product-card");
      await expect(selectedCard).toBeVisible();
      await expect(selectedCard).toContainText("Indomie Goreng");

      // Check 1-column .catat-meta-pair up to 520px and .catat-date-row without inflating Tanggal label
      const layoutMetrics = await page.evaluate(() => {
        const metaPair = document.querySelector(".catat-meta-pair");
        const dateLabel = document.querySelector('.catat-meta-field label[for="catat-sheet-date"]');
        const dateInput = document.querySelector("#catat-sheet-date");
        const chipBar = document.querySelector(".catat-date-row .quick-date-chip-bar");
        const body = document.querySelector(".vaul-sheet-body");
        const qtyInput = document.querySelector('input[aria-label="Jumlah beli"]');
        const nomInput = document.querySelector('input[aria-label="Nominal transaksi"]');
        const sourceBtn = Array.from(document.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Uang Toko")
        );
        return {
          cols: metaPair ? getComputedStyle(metaPair).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
          labelHeight: dateLabel ? dateLabel.getBoundingClientRect().height : 999,
          dateWidth: dateInput ? dateInput.getBoundingClientRect().width : 0,
          chipBarVisible: Boolean(chipBar && chipBar.getBoundingClientRect().height >= 44),
          bodyTop: body ? body.getBoundingClientRect().top : 0,
          bodyBottom: body ? body.getBoundingClientRect().bottom : 0,
          prodBottom: document.querySelector(".catat-selected-product-card")?.getBoundingClientRect().bottom ?? 9999,
          qtyBottom: qtyInput?.getBoundingClientRect().bottom ?? 9999,
          nomBottom: nomInput?.getBoundingClientRect().bottom ?? 9999,
          sourceBottom: sourceBtn?.getBoundingClientRect().bottom ?? 9999,
          docOverflow: document.documentElement.scrollWidth,
        };
      });

      expect(layoutMetrics.docOverflow, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(layoutMetrics.cols, `1-column .catat-meta-pair at ${width}px`).toBe(1);
      expect(layoutMetrics.labelHeight, `Tanggal label stays compact at ${width}px`).toBeLessThan(26);
      expect(layoutMetrics.dateWidth, `date input >= 180px at ${width}px`).toBeGreaterThanOrEqual(180);
      expect(layoutMetrics.chipBarVisible, `quick date chips accessible at ${width}px`).toBe(true);
      if (width >= 390) {
        expect(layoutMetrics.sourceBottom, `core BELANJA controls fit in 1 screen at ${width}px`).toBeLessThanOrEqual(
          layoutMetrics.bodyBottom + 24
        );
      }

      // Swipe-down guard: focusing input sets data-vaul-no-drag="true" on .vaul-sheet-body
      const nominalBox = page.getByRole("textbox", { name: "Nominal transaksi" });
      await nominalBox.click();
      await expect(page.locator(".vaul-sheet-body")).toHaveAttribute("data-vaul-no-drag", "true");

      await page.keyboard.press("Escape");
      await expect(selectedCard).toBeHidden();
    }

    // Verify "Ganti" toggle, draft persistence across accidental close, and explicit "Reset"
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await page.getByRole("button", { name: "Ganti", exact: true }).click();
    await expect(page.locator(".catat-belanja-picker-expanded")).toBeVisible();
    await page.getByRole("button", { name: "Ringkas", exact: true }).click();
    await expect(page.locator(".catat-selected-product-card")).toBeVisible();

    const nominalBox = page.getByRole("textbox", { name: "Nominal transaksi" });
    await nominalBox.fill("110000");
    await page.locator("#catat-sheet-notes").fill("Nota grosir pagi");

    // Accidental close via Escape -> reopen must preserve draft
    await page.keyboard.press("Escape");
    await expect(page.locator(".catat-selected-product-card")).toBeHidden();
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Nominal transaksi" })).toHaveValue("110.000");
    await expect(page.locator("#catat-sheet-notes")).toHaveValue("Nota grosir pagi");
    await expect(page.getByText("Draft tersimpan selama sesi")).toBeVisible();

    // Explicit Reset clears the active draft
    await page.getByRole("button", { name: "Reset form pencatatan" }).click();
    await expect(page.getByRole("textbox", { name: "Nominal transaksi" })).toHaveValue("");
    await expect(page.locator("#catat-sheet-notes")).toHaveValue("");
    await expect(page.getByText("Draft tersimpan selama sesi")).toBeHidden();

    // Consolidated CatatScreen route works when opening "Keranjang"
    await page.getByRole("button", { name: /keranjang/i }).click();
    await expect(page.getByRole("heading", { name: /Pilih barang \(1\)/i })).toBeVisible({ timeout: 5000 });
    await expect(page.locator("#prod-card-prod-indomie")).toBeVisible();
  });
});

