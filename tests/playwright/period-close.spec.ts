import { expect, test, type Page } from "@playwright/test";

interface StoredMockEvent {
  id: string;
  seq: number;
  kind: string;
  occurred_at: string | null;
  occurred_precision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  recorded_at: string;
  payload: Record<string, unknown>;
  supersedes_event_id: string | null;
  idempotency_key: string;
}

async function setupAuthenticatedMockPeriodStore(
  page: Page,
  capturedBatches: Array<Record<string, unknown>>,
) {
  let currentSeq = 6;
  const events: StoredMockEvent[] = [
    {
      id: "evt-seed-mie",
      seq: 1,
      kind: "product_upsert",
      occurred_at: null,
      occurred_precision: "NOT_APPLICABLE",
      recorded_at: "2026-12-01T01:00:00.000Z",
      payload: {
        id: "prod-mie",
        name: "Indomie Goreng",
        category: "Makanan",
        unit: "Dus (40 pcs)",
        packSize: 40,
        costPerPack: 120_000,
        sellingPricePerUnit: 3_500,
        icon: "🍜",
        active: true,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-mie",
    },
    {
      id: "evt-open-mie",
      seq: 2,
      kind: "stock_movement",
      occurred_at: "2026-12-02T08:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-02T08:00:00.000Z",
      payload: {
        id: "mov-open-mie",
        occurredAt: "2026-12-02T08:00:00.000Z",
        productId: "prod-mie",
        type: "CHECK_ADJUSTMENT",
        quantity: 65,
        unit: "pcs",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-open-mie",
    },
    {
      id: "evt-check-mie",
      seq: 3,
      kind: "stock_movement",
      occurred_at: "2026-12-04T18:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-04T18:00:00.000Z",
      payload: {
        id: "mov-check-mie",
        occurredAt: "2026-12-04T18:00:00.000Z",
        productId: "prod-mie",
        type: "CHECK_ADJUSTMENT",
        quantity: 25,
        unit: "pcs",
        discountSoldUnits: 0,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-check-mie",
    },
    {
      id: "evt-exp-1",
      seq: 4,
      kind: "expense",
      occurred_at: "2026-12-04T19:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-04T19:00:00.000Z",
      payload: {
        id: "exp-1",
        occurredAt: "2026-12-04T19:00:00.000Z",
        description: "Plastik kasir",
        amount: 2_500,
        sourceMoney: "LACI",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-exp-1",
    },
    {
      id: "evt-dep-1",
      seq: 5,
      kind: "deposit",
      occurred_at: "2026-12-05T10:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-05T10:00:00.000Z",
      payload: {
        id: "dep-1",
        occurredAt: "2026-12-05T10:00:00.000Z",
        expectedAmount: 137_500,
        receivedAmount: 132_500,
        discrepancy: -5_000,
      },
      supersedes_event_id: null,
      idempotency_key: "seed-dep-1",
    },
    {
      id: "evt-wdr-1",
      seq: 6,
      kind: "owner_withdrawal",
      occurred_at: "2026-12-05T11:00:00.000Z",
      occurred_precision: "INSTANT",
      recorded_at: "2026-12-05T11:00:00.000Z",
      payload: {
        id: "wdr-1",
        occurredAt: "2026-12-05T11:00:00.000Z",
        amount: 5_000,
        note: "Prive awal",
      },
      supersedes_event_id: null,
      idempotency_key: "seed-wdr-1",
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
      const sliced = events.filter((e) => e.seq > afterSeq);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: sliced, nextAfterSeq: currentSeq }),
      });
      return;
    }

    if (req.method() === "POST") {
      const body = req.postDataJSON() as {
        expectedLastSeq: number;
        events: Array<{
          id: string;
          kind: string;
          occurredAt: string | null;
          occurredPrecision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
          idempotencyKey: string;
          payload: Record<string, unknown>;
          supersedesEventId?: string | null;
        }>;
      };
      capturedBatches.push(body);
      const inserted: StoredMockEvent[] = body.events.map((ev) => {
        currentSeq += 1;
        const row: StoredMockEvent = {
          id: ev.id,
          seq: currentSeq,
          kind: ev.kind,
          occurred_at: ev.occurredAt,
          occurred_precision: ev.occurredPrecision,
          recorded_at: new Date().toISOString(),
          payload: ev.payload,
          supersedes_event_id: ev.supersedesEventId ?? null,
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
}

test.describe("Flexible Period Close (Tutup Periode)", () => {
  test("closes a flexible datetime range, locks snapshot, shows prior variance note in Setoran, and blocks backdated entries", async ({ page }, testInfo) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    await page.setViewportSize({ width: 390, height: 844 });
    await setupAuthenticatedMockPeriodStore(page, capturedBatches);

    // Wait for home navigation and open Laporan -> Setoran Mitra -> Tutup dan Koreksi
    const bottomNav = page.getByRole("navigation", { name: "Navigasi Bawah" });
    await expect(bottomNav).toBeVisible({ timeout: 10_000 });
    await bottomNav.getByRole("button", { name: /Laporan/i }).click();

    await page.locator("#main").getByRole("button", { name: /^Setoran Mitra$/i }).click();
    await page.getByRole("button", { name: /Tutup dan Koreksi/i }).click();
    await expect(page.getByRole("heading", { name: "Tutup Periode" })).toBeVisible();

    await page.getByLabel("Mulai periode").fill("2026-12-01T00:00");
    await page.getByLabel("Akhir periode").fill("2026-12-06T23:00");
    await page.getByRole("button", { name: /Label & Catatan/i }).click();
    await page.locator("#pm-label").fill("Minggu Pertama Des");
    await page.locator("#pm-variance-note").fill("Kurang Rp 5.000 dibayar mitra Senin");

    await expect(page.getByText(/Kurang Rp 5\.000/i)).toBeVisible();

    await page.getByRole("button", { name: /Tutup dan kunci periode/i }).click();
    await expect(page.getByRole("heading", { name: "Konfirmasi tutup periode" })).toBeVisible();
    await page.getByRole("button", { name: /Ya, kunci periode/i }).click();

    // Verify period_closed event was committed
    await expect.poll(() => capturedBatches.length, { timeout: 5_000 }).toBe(1);
    const closedEvent = (capturedBatches[0].events as Array<{ kind: string; payload: Record<string, unknown> }>).find(
      (e) => e.kind === "period_closed",
    );
    expect(closedEvent).toBeDefined();
    expect(closedEvent!.payload.isLocked).toBe(true);
    expect(closedEvent!.payload.label).toBe("Minggu Pertama Des");
    expect(closedEvent!.payload.varianceStatus).toBe("SHORTAGE");
    expect(closedEvent!.payload.varianceAmount).toBe(5_000);
    expect(closedEvent!.payload.varianceNote).toBe("Kurang Rp 5.000 dibayar mitra Senin");
    expect(closedEvent!.payload.carryoverStockUnits).toBe(25);
    expect(closedEvent!.payload.finalCashBalance).toBe(5_000);

    // Peak-end card + expandable Periode Ditutup card are visible
    await expect(page.getByText("Periode Berhasil Dikunci")).toBeVisible();
    const lockedTrigger = page.getByRole("button", { name: /Minggu Pertama Des/i });
    await expect(lockedTrigger).toBeVisible();
    await lockedTrigger.click();
    await expect(page.getByText("Kurang Rp 5.000 dibayar mitra Senin")).toBeVisible();

    // Return via "Kembali ke Setoran Mitra" and verify Setoran shows prior variance + note
    await page.getByRole("button", { name: /Kembali ke Setoran Mitra/i }).click();
    const varianceCard = page.locator('section[aria-label="Status setoran periode sebelumnya"]');
    await expect(varianceCard).toBeVisible();
    await expect(varianceCard).toContainText("Kurang Setor");
    await expect(varianceCard).toContainText("tidak terbawa ke siklus baru");
    await expect(varianceCard).toContainText("Kurang Rp 5.000 dibayar mitra Senin");
    await page.screenshot({ path: testInfo.outputPath("setoran-prior-variance.png"), fullPage: false });

    // Attempting to record a transaction inside locked date 2026-12-03 must be blocked proactively without POSTing
    await bottomNav.getByRole("button", { name: "Catat" }).click();
    const sheetDialog = page.getByRole("dialog");
    await expect(sheetDialog).toBeVisible();
    await sheetDialog.getByRole("tab", { name: "Biaya" }).click();
    await sheetDialog.getByRole("textbox", { name: "Nominal transaksi" }).fill("5000");
    await sheetDialog.getByRole("button", { name: "Kantong Plastik" }).click();
    await sheetDialog.locator("#catat-sheet-date").fill("2026-12-03");

    const lockedAlert = sheetDialog.getByRole("alert");
    await expect(lockedAlert).toBeVisible({ timeout: 5_000 });
    await expect(lockedAlert).toContainText(/periode terkunci|Minggu Pertama Des/i);
    await expect(sheetDialog.getByRole("button", { name: /^Simpan$/i })).toBeDisabled();
    expect(capturedBatches.length).toBe(1);
  });

  test("maintains zero horizontal overflow and >= 44px touch targets across all required viewports", async ({ page }, testInfo) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    await setupAuthenticatedMockPeriodStore(page, capturedBatches);

    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const nav =
        width >= 768
          ? page.getByLabel("Navigasi Desktop")
          : page.getByRole("navigation", { name: "Navigasi Bawah" });
      await expect(nav).toBeVisible({ timeout: 10_000 });
      await nav.getByRole("button", { name: /Laporan/i }).click();
      await page.locator("#main").getByRole("button", { name: /^Setoran Mitra$/i }).click();
      await page.getByRole("button", { name: /Tutup dan Koreksi/i }).click();
      await expect(page.getByRole("heading", { name: "Tutup Periode" })).toBeVisible();

      const overflow = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(overflow.doc, `document overflow at ${width}px`).toBeLessThanOrEqual(width);
      expect(overflow.body, `body overflow at ${width}px`).toBeLessThanOrEqual(width);

      const closeBtnBox = await page.getByRole("button", { name: /Tutup dan kunci periode/i }).boundingBox();
      expect(closeBtnBox?.height ?? 0, `close button height at ${width}px`).toBeGreaterThanOrEqual(44);

      if (width === 320 || width === 1440) {
        await page.screenshot({ path: testInfo.outputPath(`period-close-${width}.png`), fullPage: true });
      }
    }
  });

  test("preserves full transaction history on close and supports Consolidated Deletion Archive Undo/Redo", async ({ page }, testInfo) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    let currentSeq = 8;
    const events: StoredMockEvent[] = [
      {
        id: "evt-seed-mie",
        seq: 1,
        kind: "product_upsert",
        occurred_at: null,
        occurred_precision: "NOT_APPLICABLE",
        recorded_at: "2026-12-01T01:00:00.000Z",
        payload: {
          id: "prod-mie",
          name: "Indomie Goreng",
          category: "Makanan",
          unit: "Dus (40 pcs)",
          packSize: 40,
          costPerPack: 120_000,
          sellingPricePerUnit: 3_500,
          icon: "🍜",
          active: true,
        },
        supersedes_event_id: null,
        idempotency_key: "seed-mie",
      },
      {
        id: "evt-pur-1",
        seq: 2,
        kind: "purchase",
        occurred_at: "2026-12-01T08:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-01T08:00:00.000Z",
        payload: {
          id: "pur-1",
          occurredAt: "2026-12-01T08:00:00.000Z",
          productId: "prod-mie",
          packs: 1,
          unitsPerPack: 40,
          totalCost: 120_000,
          sourceMoney: "SETORAN",
        },
        supersedes_event_id: null,
        idempotency_key: "seed-pur-1",
      },
      {
        id: "evt-mov-pur-1",
        seq: 3,
        kind: "stock_movement",
        occurred_at: "2026-12-01T08:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-01T08:00:00.000Z",
        payload: {
          id: "mov-pur-1",
          occurredAt: "2026-12-01T08:00:00.000Z",
          productId: "prod-mie",
          type: "IN_PURCHASE",
          quantity: 40,
          unit: "pcs",
        },
        supersedes_event_id: null,
        idempotency_key: "seed-mov-pur-1",
      },
      {
        id: "evt-dmg-1",
        seq: 4,
        kind: "stock_movement",
        occurred_at: "2026-12-02T10:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-02T10:00:00.000Z",
        payload: {
          id: "dmg-1",
          occurredAt: "2026-12-02T10:00:00.000Z",
          productId: "prod-mie",
          type: "LOSS_DAMAGE",
          quantity: 2,
          unit: "pcs",
          notes: "Kemasan sobek",
        },
        supersedes_event_id: null,
        idempotency_key: "seed-dmg-1",
      },
      {
        id: "evt-check-1",
        seq: 5,
        kind: "stock_movement",
        occurred_at: "2026-12-04T18:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-04T18:00:00.000Z",
        payload: {
          id: "mov-check-1",
          occurredAt: "2026-12-04T18:00:00.000Z",
          productId: "prod-mie",
          type: "CHECK_ADJUSTMENT",
          quantity: 28,
          unit: "pcs",
          discountSoldUnits: 0,
        },
        supersedes_event_id: null,
        idempotency_key: "seed-check-1",
      },
      {
        id: "evt-inc-1",
        seq: 6,
        kind: "other_income",
        occurred_at: "2026-12-04T12:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-04T12:00:00.000Z",
        payload: {
          id: "inc-1",
          occurredAt: "2026-12-04T12:00:00.000Z",
          name: "Seduh kopi",
          nominal: 5_000,
          quantity: 1,
          totalAmount: 5_000,
        },
        supersedes_event_id: null,
        idempotency_key: "seed-inc-1",
      },
      {
        id: "evt-exp-deleted",
        seq: 7,
        kind: "expense",
        occurred_at: "2026-12-03T09:00:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-03T09:00:00.000Z",
        payload: {
          id: "exp-deleted",
          occurredAt: "2026-12-03T09:00:00.000Z",
          description: "Es batu salah ketik",
          amount: 15_000,
          sourceMoney: "LACI",
        },
        supersedes_event_id: null,
        idempotency_key: "seed-exp-del",
      },
      {
        id: "evt-rem-exp",
        seq: 8,
        kind: "record_removed",
        occurred_at: "2026-12-03T09:15:00.000Z",
        occurred_precision: "INSTANT",
        recorded_at: "2026-12-03T09:15:00.000Z",
        payload: {
          targetType: "expense",
          id: "exp-deleted",
          reason: "Salah ketik nominal kasir",
        },
        supersedes_event_id: "evt-exp-deleted",
        idempotency_key: "seed-rem-exp",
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
        const sliced = events.filter((e) => e.seq > afterSeq);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ events: sliced, nextAfterSeq: currentSeq }),
        });
        return;
      }

      if (req.method() === "POST") {
        const body = req.postDataJSON() as {
          events: Array<{
            id: string;
            kind: string;
            occurredAt: string | null;
            occurredPrecision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
            idempotencyKey: string;
            payload: Record<string, unknown>;
            supersedesEventId?: string | null;
          }>;
        };
        capturedBatches.push(body);
        const inserted: StoredMockEvent[] = body.events.map((ev) => {
          currentSeq += 1;
          const row: StoredMockEvent = {
            id: ev.id,
            seq: currentSeq,
            kind: ev.kind,
            occurred_at: ev.occurredAt,
            occurred_precision: ev.occurredPrecision,
            recorded_at: new Date().toISOString(),
            payload: ev.payload,
            supersedes_event_id: ev.supersedesEventId ?? null,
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

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const splash = page.locator(".sakala-splash");
    if (await splash.isVisible().catch(() => false)) {
      await splash.click({ timeout: 1500 }).catch(() => {});
    }

    const bottomNav = page.getByRole("navigation", { name: "Navigasi Bawah" });
    await expect(bottomNav).toBeVisible({ timeout: 10_000 });
    await bottomNav.getByRole("button", { name: /Laporan/i }).click();
    await page.locator("#main").getByRole("button", { name: /^Setoran Mitra$/i }).click();
    await page.getByRole("button", { name: /Tutup dan Koreksi/i }).click();

    await page.getByLabel("Mulai periode").fill("2026-12-01T00:00");
    await page.getByLabel("Akhir periode").fill("2026-12-05T23:00");
    await page.getByRole("button", { name: /Label & Catatan/i }).click();
    await page.locator("#pm-label").fill("Audit Riwayat Des");

    // Deleted item count appears in summary disclosure without blocking lock
    await expect(page.getByRole("button", { name: /Rincian kas periode \(1 catatan terhapus\)/i })).toBeVisible();
    const lockBtn = page.getByRole("button", { name: /Tutup dan kunci periode/i });
    await expect(lockBtn).toBeEnabled();
    await lockBtn.click();
    await page.getByRole("button", { name: /Ya, kunci periode/i }).click();

    await expect.poll(() => capturedBatches.length, { timeout: 5_000 }).toBe(1);
    const closedEvent = (capturedBatches[0].events as Array<{ kind: string; payload: Record<string, unknown> }>).find(
      (e) => e.kind === "period_closed",
    );
    expect(closedEvent).toBeDefined();
    expect(closedEvent!.payload.label).toBe("Audit Riwayat Des");

    // Open Consolidated Deletion Archive & Recovery Drawer
    await page.getByRole("button", { name: /Arsip Terhapus & Pemulihan/i }).click();
    const archiveDialog = page.getByRole("dialog");
    await expect(archiveDialog).toBeVisible();
    await expect(archiveDialog.getByRole("heading", { name: "Arsip Terhapus & Pemulihan" })).toBeVisible();
    await expect(archiveDialog.getByText(/Es batu salah ketik/i)).toBeVisible();

    // Filter search + manual selection + Undo restore
    await archiveDialog.getByLabel("Cari catatan terhapus").fill("Es batu");
    const selectCheckbox = archiveDialog.getByRole("checkbox", { name: /Pilih .*Es batu salah ketik/i });
    await selectCheckbox.click();
    await archiveDialog.locator("#archive-reason-input").fill("Dipulihkan setelah verifikasi nota fisik");
    await archiveDialog.getByRole("button", { name: /Pulihkan Pilihan \(1\)/i }).click();

    await expect.poll(() => capturedBatches.length, { timeout: 5_000 }).toBe(2);
    const restoreEvent = (capturedBatches[1].events as Array<{ kind: string; supersedesEventId?: string | null; payload: Record<string, unknown> }>).find(
      (e) => e.kind === "expense",
    );
    expect(restoreEvent).toBeDefined();
    expect(restoreEvent!.supersedesEventId).toBe("evt-rem-exp");

    // Switch to Restored tab and execute Redo Delete
    await archiveDialog.getByRole("button", { name: /Dipulihkan \(1\)/i }).click();
    await expect(archiveDialog.getByText(/Es batu salah ketik/i)).toBeVisible();
    await archiveDialog.getByRole("checkbox", { name: /Pilih .*Es batu salah ketik/i }).click();
    await archiveDialog.getByRole("button", { name: /Hapus Lagi Pilihan \(1\)/i }).click();

    await expect.poll(() => capturedBatches.length, { timeout: 5_000 }).toBe(3);
    const redoEvent = (capturedBatches[2].events as Array<{ kind: string; payload: Record<string, unknown> }>).find(
      (e) => e.kind === "record_removed",
    );
    expect(redoEvent).toBeDefined();
    expect(redoEvent!.payload.action).toBe("REDO_DELETE");

    await archiveDialog.getByRole("button", { name: /Jejak Audit Penghapusan/i }).click();
    await archiveDialog.screenshot({ path: testInfo.outputPath("period-archive-audit-drawer.png") });
    await page.keyboard.press("Escape");
    await expect(archiveDialog).toBeHidden();

    // Expand Periode Ditutup card and verify closed snapshot remains immutable
    const lockedTrigger = page.getByRole("button", { name: /Audit Riwayat Des/i });
    await lockedTrigger.click();
    await expect(page.getByText("Stok terbawa", { exact: true })).toBeVisible();

    // Open Riwayat via Beranda -> Lihat semua aktivitas -> Kartu and confirm closed-period income remains visible with no direct deletion button
    await bottomNav.getByRole("button", { name: "Beranda" }).click();
    await page.getByRole("button", { name: /Lihat semua aktivitas/i }).click();
    await page.getByRole("button", { name: /^Kartu$/i }).click();

    const incomeRow = page.getByRole("button", { name: /Seduh kopi/i }).first();
    await expect(incomeRow).toBeVisible();
    await expect(incomeRow.getByText("Terkunci")).toBeVisible();
    await incomeRow.click();

    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog.getByRole("button", { name: /Batalkan/i })).toHaveCount(0);
    await expect(detailDialog.getByRole("button", { name: /Hapus Riwayat Catatan/i })).toHaveCount(0);
  });
});
