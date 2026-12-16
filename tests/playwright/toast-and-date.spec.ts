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
      expect(metrics.fontSize, `date input fontSize <= 12.5px at ${width}px`).toBeLessThanOrEqual(12.5);
      expect(metrics.fontSize, `date input fontSize >= 12px at ${width}px`).toBeGreaterThanOrEqual(12);
      expect(metrics.scrollWidth, `date input content overflow at ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 2);
      expect(metrics.width, `date input width roomy enough for dd/mm/yyyy at ${width}px`).toBeGreaterThanOrEqual(180);

      await page.keyboard.press("Escape");
      await expect(dateInput).toBeHidden();
    }
  });

  test("keeps CatatBottomSheet tabs, long Rupiah input, and focused fields unclipped on 320px and short keyboard viewports", async ({ page }) => {
    await openAuthenticatedStore(page);

    for (const vp of [
      { width: 320, height: 568 },
      { width: 360, height: 420 },
    ]) {
      await page.setViewportSize(vp);
      await page.getByRole("button", { name: "Catat", exact: true }).click();
      await expect(page.locator(".vaul-sheet-content")).toBeVisible();
      await expect(page.getByRole("tab", { name: "Belanja" })).toBeInViewport();

      for (const tabLabel of ["Belanja", "Biaya", "Masuk", "Rusak", "Prive"]) {
        await page.getByRole("tab", { name: tabLabel }).click({ force: true });
        await page.waitForTimeout(160);

        const sheetMetrics = await page.evaluate(() => {
          const tabs = document.querySelector(".catat-mode-tabs")!;
          const body = document.querySelector(".vaul-sheet-body")!;
          const tabsRect = tabs.getBoundingClientRect();
          const tabNodes = Array.from(document.querySelectorAll(".catat-mode-tab"));
          const clippedTabs = tabNodes
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.right > tabsRect.right + 1 || r.left < tabsRect.left - 1;
            })
            .map((el) => el.textContent?.trim() ?? "");
          const minTabHeight = Math.min(...tabNodes.map((el) => el.getBoundingClientRect().height));
          return {
            clippedTabs,
            minTabHeight,
            bodyHeight: body.getBoundingClientRect().height,
            bodyOverflowX: body.scrollWidth > body.clientWidth + 1,
            docOverflowX: document.documentElement.scrollWidth,
          };
        });

        expect(sheetMetrics.clippedTabs, `clipped mode tabs in ${tabLabel} at ${vp.width}x${vp.height}`).toEqual([]);
        expect(sheetMetrics.minTabHeight, `tab height >= 44px in ${tabLabel} at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
        expect(sheetMetrics.bodyHeight, `body height roomy enough at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(220);
        expect(sheetMetrics.bodyOverflowX, `no horizontal sheet body overflow in ${tabLabel}`).toBe(false);
        expect(sheetMetrics.docOverflowX, `no document overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(vp.width);
      }

      await page.getByRole("tab", { name: "Belanja" }).click({ force: true });
      await expect(page.getByRole("button", { name: /Semua kategori/i })).toBeAttached();
      await page.waitForTimeout(240);
      const nominalInput = page.getByRole("textbox", { name: "Nominal transaksi" });
      await nominalInput.fill("100000000");
      const nominalClip = await nominalInput.evaluate((el) => {
        const input = el as HTMLInputElement;
        return input.scrollWidth > input.clientWidth + 1;
      });
      expect(nominalClip, `100.000.000 should not clip horizontally at ${vp.width}x${vp.height}`).toBe(false);

      const notesInput = page.locator("#catat-sheet-notes");
      await notesInput.focus();
      await page.waitForTimeout(300);
      const notesVisibleInBody = await page.evaluate(() => {
        const body = document.querySelector(".vaul-sheet-body")!.getBoundingClientRect();
        const notes = document.querySelector("#catat-sheet-notes")!.getBoundingClientRect();
        return notes.top >= body.top - 2 && notes.bottom <= body.bottom + 2;
      });
      expect(notesVisibleInBody, `focused notes field framed inside body at ${vp.width}x${vp.height}`).toBe(true);

      await page.keyboard.press("Escape");
      await expect(page.locator(".vaul-sheet-content")).toBeHidden();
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
});
