import { expect, test, type Page } from "@playwright/test";

async function openSeededStore(page: Page) {
  let currentSeq = 2;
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
    {
      id: "evt-seed-aqua",
      seq: 2,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-01T01:05:00.000Z",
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
      idempotency_key: "seed-aqua",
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

test.describe("Catat Transaksi BottomSheet UX & Keyboard Readability", () => {
  test("supports clear top-to-bottom Belanja/Biaya/Masuk/Rusak/Prive flows with explicit cash source labels", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => {
      if (err.message.includes("WebSocket") || err.message.includes("websocket")) return;
      pageErrors.push(err.message);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await openSeededStore(page);

    // Open Catat Transaksi
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    const sheet = page.locator(".vaul-sheet-content");
    await expect(sheet).toBeVisible();

    // 1. Belanja: Top utility row (1. Produk in Toko green, 2. Keranjang, 3. Baca Nota), compact uniform size, NO 20/50/100/200 rb chips
    const utilityButtons = sheet.locator(".catat-belanja-secondary-row .catat-belanja-secondary-btn");
    await expect(utilityButtons).toHaveCount(3);
    await expect(utilityButtons.nth(0)).toContainText("Produk");
    await expect(utilityButtons.nth(0)).toHaveAttribute("aria-label", "Tambah produk baru");
    await expect(utilityButtons.nth(1)).toContainText("Keranjang");
    await expect(utilityButtons.nth(1)).toHaveAttribute("aria-label", "Buka keranjang belanja banyak barang");
    await expect(utilityButtons.nth(2)).toContainText("Baca Nota");
    await expect(utilityButtons.nth(2)).toHaveAttribute("aria-label", "Baca nota atau struk belanja");
    for (const removed of ["20 rb", "50 rb", "100 rb", "200 rb"]) {
      await expect(sheet.getByRole("button", { name: removed, exact: true })).toHaveCount(0);
    }

    await page.evaluate(async () => {
      const sheetEl = document.querySelector(".vaul-sheet-content");
      if (!sheetEl) return;
      const anims = sheetEl.getAnimations({ subtree: true });
      await Promise.allSettled(anims.map((a) => a.finished));
    });

    const belanjaBtnAudit = await page.evaluate(() => {
      const uangToko = Array.from(document.querySelectorAll(".catat-pill-chip")).find((el) =>
        el.textContent?.includes("Uang Toko")
      ) as HTMLElement | undefined;
      const utilRow = document.querySelector(".catat-belanja-secondary-row") as HTMLElement | null;
      const prodCard = document.querySelector(".catat-selected-product-card") as HTMLElement | null;
      const btns = Array.from(
        document.querySelectorAll(".catat-belanja-secondary-row .catat-belanja-secondary-btn")
      ) as HTMLElement[];
      if (!uangToko || !utilRow || !prodCard || btns.length !== 3) return null;
      const uangStyle = getComputedStyle(uangToko);
      const prodStyle = getComputedStyle(btns[0]);
      const rects = btns.map((b) => b.getBoundingClientRect());
      return {
        utilAboveProduct: utilRow.getBoundingClientRect().bottom <= prodCard.getBoundingClientRect().top + 2,
        sameBg: prodStyle.backgroundColor === uangStyle.backgroundColor,
        sameColor: prodStyle.color === uangStyle.color,
        hasAccentBorder:
          prodStyle.borderTopColor !== "rgba(0, 0, 0, 0)" &&
          prodStyle.borderTopColor !== "transparent" &&
          parseFloat(prodStyle.borderTopWidth) >= 1,
        maxWidthDiff: Math.max(...rects.map((r) => r.width)) - Math.min(...rects.map((r) => r.width)),
        maxHeightDiff: Math.max(...rects.map((r) => r.height)) - Math.min(...rects.map((r) => r.height)),
        minHeight: Math.min(...rects.map((r) => r.height)),
        maxHeight: Math.max(...rects.map((r) => r.height)),
      };
    });
    expect(belanjaBtnAudit).not.toBeNull();
    expect(belanjaBtnAudit!.utilAboveProduct).toBe(true);
    expect(belanjaBtnAudit!.sameBg).toBe(true);
    expect(belanjaBtnAudit!.sameColor).toBe(true);
    expect(belanjaBtnAudit!.hasAccentBorder).toBe(true);
    expect(belanjaBtnAudit!.maxWidthDiff).toBeLessThanOrEqual(1.5);
    expect(belanjaBtnAudit!.maxHeightDiff).toBeLessThanOrEqual(1.5);
    expect(belanjaBtnAudit!.minHeight).toBeGreaterThanOrEqual(44);
    expect(belanjaBtnAudit!.maxHeight).toBeLessThanOrEqual(64);

    await expect(sheet.locator(".catat-selected-product-name")).toHaveText("Indomie Goreng");
    await expect(sheet.getByRole("button", { name: "Uang Toko" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Uang Pribadi" })).toBeVisible();

    await sheet.getByRole("textbox", { name: "Nominal transaksi" }).fill("100000");
    await expect(sheet.locator(".catat-pack-preview-pill")).toContainText("1 × 40 = 40 pcs");
    await expect(sheet.locator(".catat-pack-preview-pill")).toContainText("Modal ±");

    // Clear nominal using instant clear button -> no .ux-readiness-hint card; submit CTA turns red incomplete
    await page.getByRole("button", { name: "Hapus nominal" }).click();
    await expect(sheet.locator(".ux-readiness-hint")).toHaveCount(0);
    const belanjaSubmitBtn = sheet.locator(".catat-submit-cta");
    await expect(belanjaSubmitBtn).toHaveClass(/is-incomplete/);
    await expect(belanjaSubmitBtn).toHaveAttribute("data-incomplete", "true");
    await expect(belanjaSubmitBtn).toContainText(/Belum lengkap/i);
    await belanjaSubmitBtn.click();
    await expect(page.getByText(/Belum lengkap:/i)).toBeVisible();
    await expect(sheet).toBeVisible();

    // Inline SearchableCombobox product switch without leaving sheet
    await page.getByRole("button", { name: "Ganti" }).click();
    await page.getByRole("button", { name: /Cari semua barang di katalog/ }).click();
    await page.getByRole("option", { name: /Aqua Botol 600ml/ }).click();
    await expect(sheet.locator(".catat-selected-product-name")).toHaveText("Aqua Botol 600ml");

    // 2. Biaya: Biaya Rutin / Diskon at top (above nominal), NO 5/10/20/50 rb, 4 presets above Keterangan, Listrik / Token note template
    await page.getByRole("tab", { name: "Biaya" }).click();
    await expect(sheet.getByRole("button", { name: "Biaya Rutin" })).toBeVisible();
    for (const removed of ["5 rb", "10 rb", "20 rb", "50 rb"]) {
      await expect(sheet.getByRole("button", { name: removed, exact: true })).toHaveCount(0);
    }
    const biayaPresetTexts = await sheet.locator(".catat-quick-grid .catat-quick-tile-name").allTextContents();
    expect(biayaPresetTexts).toEqual(["Kantong Plastik", "Gas Elpiji", "Es Batu", "Sabun Cuci"]);
    await expect(sheet.getByRole("button", { name: "Listrik / Token", exact: true })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Bayar tunai", exact: true })).toHaveCount(0);

    const biayaOrderAudit = await page.evaluate(() => {
      const topSwitch = document.querySelector(".catat-biaya-top-switch")?.getBoundingClientRect();
      const nomCard = document.querySelector(".catat-nominal-card")?.getBoundingClientRect();
      const quickGrid = document.querySelector(".catat-quick-grid")?.getBoundingClientRect();
      const nameInput = document.querySelector("#catat-expense-name")?.getBoundingClientRect();
      if (!topSwitch || !nomCard || !quickGrid || !nameInput) return null;
      return {
        toggleAboveNominal: topSwitch.bottom <= nomCard.top + 2,
        presetsAboveInput: quickGrid.bottom <= nameInput.top + 2,
      };
    });
    expect(biayaOrderAudit).toEqual({ toggleAboveNominal: true, presetsAboveInput: true });

    await page.getByRole("button", { name: "Gas Elpiji" }).click();
    await expect(sheet.locator("#catat-expense-name")).toHaveValue("Gas Elpiji");
    await sheet.getByRole("textbox", { name: "Nominal transaksi" }).fill("20000");
    await expect(sheet.getByRole("textbox", { name: "Nominal transaksi" })).toHaveValue("20.000");
    await expect(page.getByRole("button", { name: "Laci Kasir (Potong Setoran)" })).toBeVisible();

    // 3. Diskon: Premium weekday dropdown + Berkah Jumat + NO Potongan Nota preset + presets above Keterangan Diskon
    await page.getByRole("button", { name: "Diskon", exact: true }).click();
    await expect(sheet.getByText(/Hari Diskon \(Opsional/)).toBeVisible();
    const dayDropdownBtn = sheet.getByRole("button", { name: "Hari Diskon" });
    await expect(dayDropdownBtn).toContainText("Semua Hari");
    await dayDropdownBtn.click();
    await sheet.getByRole("option", { name: "Senin" }).click();
    await expect(dayDropdownBtn).toContainText("Senin");

    const diskonPresets = await sheet.locator(".catat-quick-grid .catat-quick-tile-name").allTextContents();
    expect(diskonPresets).toContain("Berkah Jumat");
    expect(diskonPresets).not.toContain("Potongan Nota");
    await expect(sheet.getByRole("button", { name: "Berkah Jumat" }).first()).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Potongan pelanggan", exact: true })).toHaveCount(0);

    // 4. Masuk: ONLY 2 rb & 5 rb, 4 presets above Sumber Pemasukan Lain, NO Bayar tunai
    await page.getByRole("tab", { name: "Masuk" }).click();
    const masukNominalChips = await sheet.locator('.quick-nominal-row[aria-label="Pilih cepat nominal"] .quick-nominal-chip').allTextContents();
    expect(masukNominalChips).toEqual(["2 rb", "5 rb"]);
    const masukPresetTexts = await sheet.locator(".catat-quick-grid .catat-quick-tile-name").allTextContents();
    expect(masukPresetTexts).toEqual(["Jasa seduh mie", "Titip jual", "Komisi", "Kardus bekas"]);
    await expect(sheet.getByRole("button", { name: "Bayar tunai", exact: true })).toHaveCount(0);

    const masukOrderAudit = await page.evaluate(() => {
      const quickGrid = document.querySelector(".catat-quick-grid")?.getBoundingClientRect();
      const nameInput = document.querySelector("#catat-income-name")?.getBoundingClientRect();
      if (!quickGrid || !nameInput) return null;
      return { presetsAboveInput: quickGrid.bottom <= nameInput.top + 2 };
    });
    expect(masukOrderAudit).toEqual({ presetsAboveInput: true });

    const masukNominalGridAudit = await page.evaluate(() => {
      const row = document.querySelector('.catat-mode-panel > .quick-nominal-row') as HTMLElement | null;
      const chips = Array.from(row?.querySelectorAll('.quick-nominal-chip') ?? []) as HTMLElement[];
      const cta = document.querySelector('.catat-submit-cta') as HTMLElement | null;
      const notesField = document.querySelector('#catat-sheet-notes')?.closest('.catat-meta-field') as HTMLElement | null;
      const tplRow = document.querySelector('.template-chip-row') as HTMLElement | null;
      if (!row || chips.length !== 2 || !cta || !notesField || !tplRow) return null;
      const r0 = chips[0].getBoundingClientRect();
      const r1 = chips[1].getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      return {
        ctaHeight: cta.getBoundingClientRect().height,
        chipsFillRow: Math.abs((r1.right - r0.left) - rowRect.width) <= 3,
        equalChipWidths: Math.abs(r0.width - r1.width) <= 2,
        tplNestedInNotes: notesField.contains(tplRow),
      };
    });
    expect(masukNominalGridAudit).not.toBeNull();
    expect(masukNominalGridAudit!.ctaHeight).toBeGreaterThanOrEqual(50);
    expect(masukNominalGridAudit!.chipsFillRow).toBe(true);
    expect(masukNominalGridAudit!.equalChipWidths).toBe(true);
    expect(masukNominalGridAudit!.tplNestedInNotes).toBe(true);

    await page.getByRole("button", { name: "Jasa seduh mie" }).click();
    await page.getByRole("button", { name: "5 rb" }).click();
    await page.getByRole("button", { name: "Tambah jumlah kali" }).click();
    await expect(sheet.locator(".catat-pack-preview-pill")).toContainText("masuk kas & setoran");
    await expect(sheet.locator(".catat-pack-preview-pill")).toContainText("Rp 10.000");

    // 5. Prive: NO 50/100/200/500 rb chips + nominal input + plain context note
    await page.getByRole("tab", { name: "Prive" }).click();
    for (const removed of ["50 rb", "100 rb", "200 rb", "500 rb"]) {
      await expect(sheet.getByRole("button", { name: removed, exact: true })).toHaveCount(0);
    }
    await sheet.getByRole("textbox", { name: "Nominal transaksi" }).fill("100000");
    await page.getByRole("button", { name: "Tarik keuntungan" }).click();
    await expect(sheet.locator(".catat-mode-context-note")).toContainText("Pengambilan uang pribadi pemilik");

    // 6. Rusak: Hero specimen card (NO +1/+5/+10 quick buttons), max 4 tiles + full catalog search + 4 reason cards
    await page.getByRole("tab", { name: "Rusak" }).click();
    await expect(sheet.locator(".catat-damage-hero-card")).toBeVisible();
    await expect(sheet.locator(".catat-damage-quick-adds")).toHaveCount(0);
    for (const removed of ["+1", "+5", "+10"]) {
      await expect(sheet.getByRole("button", { name: removed, exact: true })).toHaveCount(0);
    }
    await expect(sheet.getByText("Pilih barang rusak")).toBeVisible();
    expect(await sheet.locator(".catat-quick-grid .catat-quick-tile").count()).toBeLessThanOrEqual(4);
    await expect(sheet.getByText("Cari dari semua barang di katalog")).toBeVisible();
    await expect(sheet.getByText("Alasan kerusakan")).toBeVisible();
    await expect(sheet.locator(".catat-damage-reason-card")).toHaveCount(4);

    expect(pageErrors).toEqual([]);
  });

  test("keeps mobile sheet spacious and focused numeric input + label readable when soft keyboard shrinks viewport", async ({ page }) => {
    await openSeededStore(page);

    for (const vw of [390, 320]) {
      // Simulate mobile soft keyboard open (short viewport height 420px while typing)
      await page.setViewportSize({ width: vw, height: 420 });
      await page.getByRole("button", { name: "Catat", exact: true }).click();
      const sheet = page.locator(".vaul-sheet-content");
      await expect(sheet).toBeVisible();

      const nominalInput = sheet.getByRole("textbox", { name: "Nominal transaksi" });
      await nominalInput.click();
      await page.waitForTimeout(260);

      const layout = await page.evaluate(() => {
        const sheetEl = document.querySelector(".vaul-sheet-content") as HTMLElement | null;
        const headerEl = document.querySelector(".vaul-sheet-header") as HTMLElement | null;
        const bodyEl = document.querySelector(".vaul-sheet-body") as HTMLElement | null;
        const footerEl = document.querySelector(".vaul-sheet-footer") as HTMLElement | null;
        const cardEl = document.querySelector(".catat-nominal-card") as HTMLElement | null;
        const inputEl = document.querySelector(".catat-nominal-card .catat-nominal-input") as HTMLInputElement | null;
        const rpEl = document.querySelector(".catat-nominal-card .catat-nominal-rp") as HTMLElement | null;
        if (!sheetEl || !headerEl || !bodyEl || !footerEl || !cardEl || !inputEl || !rpEl) {
          return null;
        }
        const vh = window.innerHeight;
        const bodyRect = bodyEl.getBoundingClientRect();
        const inputRect = inputEl.getBoundingClientRect();
        const rpRect = rpEl.getBoundingClientRect();
        return {
          compactAttr: sheetEl.getAttribute("data-compact-viewport"),
          vh,
          bodyHeight: bodyRect.height,
          fixedChromeHeight: headerEl.getBoundingClientRect().height + footerEl.getBoundingClientRect().height,
          inputInViewport: inputRect.top >= bodyRect.top - 4 && inputRect.bottom <= bodyRect.bottom + 4,
          labelInViewport: rpRect.top >= bodyRect.top - 4 && rpRect.bottom <= bodyRect.bottom + 4,
        };
      });

      expect(layout).not.toBeNull();
      expect(layout!.compactAttr).toBe("true");
      expect(layout!.bodyHeight).toBeGreaterThanOrEqual(210);
      expect(layout!.fixedChromeHeight).toBeLessThanOrEqual(165);
      expect(layout!.inputInViewport).toBe(true);
      expect(layout!.labelInViewport).toBe(true);

      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
    }
  });

  test("keeps >= 44px touch targets, >= 12px text, no backdrop-blur, and zero horizontal overflow across 320px-1440px in all 5 modes", async ({ page }) => {
    test.setTimeout(60_000);
    await openSeededStore(page);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      if (width < 760) {
        await page.getByRole("button", { name: "Catat", exact: true }).click();
      } else {
        await page.getByRole("button", { name: "Biaya", exact: true }).click();
      }
      const sheet = page.locator(".vaul-sheet-content");
      await expect(sheet).toBeVisible();

      for (const tabName of ["Belanja", "Biaya", "Masuk", "Rusak", "Prive"]) {
        const tab = page.getByRole("tab", { name: tabName });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );

        const audit = await page.evaluate((vw) => {
          const sheetEl = document.querySelector(".vaul-sheet-content") as HTMLElement | null;
          if (!sheetEl) return { missing: true };

          const buttons = Array.from(sheetEl.querySelectorAll("button"));
          const shortButtons = buttons
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && vw < 760 && r.height < 43.5;
            })
            .map((b) => `${b.textContent?.trim() || b.getAttribute("aria-label")}: ${Math.round(b.getBoundingClientRect().height)}px`);

          const smallText = Array.from(sheetEl.querySelectorAll("span, p, label, button, input, strong, h3"))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return false;
              const txt = el.textContent?.trim();
              if (!txt && el.tagName !== "INPUT") return false;
              return parseFloat(getComputedStyle(el).fontSize) < 11.9;
            })
            .map((el) => `${el.tagName}:${el.textContent?.trim().slice(0, 20)}=${getComputedStyle(el).fontSize}`);

          const tabsEl = sheetEl.querySelector(".catat-mode-tabs") as HTMLElement | null;
          return {
            missing: false,
            docOverflow: document.documentElement.scrollWidth > vw,
            sheetOverflow: sheetEl.scrollWidth > sheetEl.clientWidth + 2,
            tabsFitAt360Plus: vw < 360 || !tabsEl ? true : tabsEl.scrollWidth <= tabsEl.clientWidth + 1,
            backdropFilter: getComputedStyle(sheetEl).backdropFilter,
            shortButtons,
            smallText,
          };
        }, width);

        expect(audit.missing, `sheet missing at ${width}px ${tabName}`).toBe(false);
        expect(audit.docOverflow, `document overflow at ${width}px ${tabName}`).toBe(false);
        expect(audit.sheetOverflow, `sheet overflow at ${width}px ${tabName}`).toBe(false);
        expect(audit.tabsFitAt360Plus, `tabs overflow at ${width}px ${tabName}`).toBe(true);
        expect(audit.backdropFilter === "none" || audit.backdropFilter === "").toBe(true);
        expect(audit.shortButtons, `buttons under 44px at ${width}px ${tabName}`).toEqual([]);
        expect(audit.smallText, `text under 12px at ${width}px ${tabName}`).toEqual([]);
      }

      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
    }
  });
});
