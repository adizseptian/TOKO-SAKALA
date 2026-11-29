import { test, expect, type Page } from "@playwright/test";
import { createDefaultPayload } from "../../src/storage/storageAdapter";
import { payloadToEvents } from "../../src/domain/eventMapper";

type PersistedEvent = {
  id: string;
  seq: number;
  kind: string;
  occurred_at: string | null;
  occurred_precision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  recorded_at: string;
  payload: Record<string, unknown>;
  supersedes_event_id: string | null;
  idempotency_key: string;
};

type MockLedger = {
  events: PersistedEvent[];
  session: boolean;
  batchAttempts: number;
  committedBatchCount: number;
  dropNextResponseAfterCommit: boolean;
  duplicateRetries: number;
  recoveryReads: number;
};

async function installMockWorker(page: Page, options: { dropNextResponseAfterCommit?: boolean } = {}) {
  const now = new Date("2026-11-29T08:00:00.000Z").toISOString();
  const seedEvents = payloadToEvents(createDefaultPayload());
  const ledger: MockLedger = {
    events: seedEvents.map((event, index) => ({
      id: event.id,
      seq: index + 1,
      kind: event.kind,
      occurred_at: event.occurredAt,
      occurred_precision: event.occurredPrecision ?? (event.occurredAt === null ? "NOT_APPLICABLE" : "INSTANT"),
      recorded_at: now,
      payload: event.payload,
      supersedes_event_id: event.supersedesEventId ?? null,
      idempotency_key: event.idempotencyKey,
    })),
    session: false,
    batchAttempts: 0,
    committedBatchCount: 0,
    dropNextResponseAfterCommit: Boolean(options.dropNextResponseAfterCommit),
    duplicateRetries: 0,
    recoveryReads: 0,
  };

  await page.route("**/api/auth/session", async (route) => {
    const method = route.request().method();
    if (method === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: ledger.session }) });
      return;
    }
    if (method === "POST") {
      ledger.session = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "set-cookie": "__Host-toko_sakala_session=playwright-session; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200" },
        body: JSON.stringify({ ok: true, expiresIn: 43200 }),
      });
      return;
    }
    if (method === "DELETE") {
      ledger.session = false;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    await route.fulfill({ status: 405, contentType: "application/json", body: JSON.stringify({ ok: false, error: "METHOD_NOT_ALLOWED" }) });
  });

  await page.route("**/api/ready", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, service: "mock-worker", dependencies: { neon: "mock", schema: "ready" } }),
    });
  });

  await page.route("**/api/v1/events/batch", async (route) => {
    ledger.batchAttempts += 1;
    if (!ledger.session) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ ok: false, error: "OWNER_SESSION_REQUIRED" }) });
      return;
    }

    const body = route.request().postDataJSON() as {
      expectedLastSeq: number;
      events: Array<{
        id: string;
        kind: string;
        occurredAt: string | null;
        occurredPrecision: PersistedEvent["occurred_precision"];
        idempotencyKey: string;
        payload: Record<string, unknown>;
        supersedesEventId?: string | null;
      }>;
    };

    const lastSeq = ledger.events.reduce((max, event) => Math.max(max, event.seq), 0);
    if (body.expectedLastSeq !== lastSeq) {
      await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ ok: false, error: "SEQUENCE_CONFLICT" }) });
      return;
    }

    const inserted: PersistedEvent[] = [];
    let sawDuplicate = false;
    for (const event of body.events) {
      const byKey = ledger.events.find((saved) => saved.idempotency_key === event.idempotencyKey);
      if (byKey) {
        if (byKey.id !== event.id || byKey.kind !== event.kind) {
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" }),
          });
          return;
        }
        sawDuplicate = true;
        ledger.duplicateRetries += 1;
        inserted.push(byKey);
        continue;
      }

      const persisted: PersistedEvent = {
        id: event.id,
        seq: ledger.events.reduce((max, saved) => Math.max(max, saved.seq), 0) + 1,
        kind: event.kind,
        occurred_at: event.occurredAt,
        occurred_precision: event.occurredPrecision,
        recorded_at: new Date().toISOString(),
        payload: event.payload,
        supersedes_event_id: event.supersedesEventId ?? null,
        idempotency_key: event.idempotencyKey,
      };
      ledger.events.push(persisted);
      inserted.push(persisted);
    }

    ledger.committedBatchCount += 1;
    if (ledger.dropNextResponseAfterCommit) {
      ledger.dropNextResponseAfterCommit = false;
      // Simulate the server committing the atomic batch while the response is lost.
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "DATABASE_OPERATION_FAILED" }),
      });
      return;
    }

    await route.fulfill({
      status: sawDuplicate ? 200 : 201,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        duplicate: sawDuplicate,
        events: inserted,
        lastSeq: ledger.events.reduce((max, event) => Math.max(max, event.seq), 0),
      }),
    });
  });

  // readEvents always adds afterSeq/limit query parameters; match the query string too.
  await page.route(/\/api\/v1\/events(?:\?.*)?$/, async (route) => {
    if (!ledger.session) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ ok: false, error: "OWNER_SESSION_REQUIRED" }) });
      return;
    }
    if (route.request().method() !== "GET") {
      await route.fulfill({ status: 405, contentType: "application/json", body: JSON.stringify({ ok: false, error: "METHOD_NOT_ALLOWED" }) });
      return;
    }
    if (ledger.batchAttempts > 0) ledger.recoveryReads += 1;
    const url = new URL(route.request().url());
    const afterSeq = Number(url.searchParams.get("afterSeq") || 0);
    const limit = Number(url.searchParams.get("limit") || 100);
    const selected = ledger.events.filter((event) => event.seq > afterSeq).sort((a, b) => a.seq - b.seq).slice(0, limit);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        events: selected,
        nextAfterSeq: selected.length ? selected[selected.length - 1].seq : afterSeq,
      }),
    });
  });

  return ledger;
}

async function logInAndOpenPurchase(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
  await page.getByLabel("Kunci akses pemilik").fill("playwright-preview-owner-key");
  await page.getByRole("button", { name: "Masuk ke TOKO SAKALA" }).click();
  await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();

  await page.getByRole("button", { name: "Catat Belanja" }).first().click();
  await expect(page.getByRole("heading", { name: /Pilih barang/ })).toBeVisible();
  await page.getByRole("button", { name: "Ubah Indomie Goreng", exact: true }).click();
  await expect(page.locator("#prod-card-indomie")).toBeVisible();
  await page.locator("#prod-card-indomie input.field-input").fill("96.000");
  await page.getByRole("button", { name: "Tambah ke keranjang" }).click();
  await expect(page.getByText(/1 barang/)).toBeVisible();
}

test.describe("Authenticated UI transaction flow — mocked Worker contract, not live Neon", () => {
  test("records a purchase, reads it back, then reloads from the authoritative event stream", async ({ page }) => {
    const ledger = await installMockWorker(page);
    await logInAndOpenPurchase(page);

    await page.getByRole("button", { name: "Simpan semua" }).click();

    await expect.poll(() => ledger.events.filter((event) => event.kind === "purchase").length).toBe(1);
    await expect.poll(() => ledger.events.filter((event) => event.kind === "stock_movement").length).toBe(1);
    const purchase = ledger.events.find((event) => event.kind === "purchase")!;
    expect(purchase.payload).toMatchObject({ productId: "indomie", packs: 1, unitsPerPack: 40, totalCost: 96000 });
    expect(ledger.committedBatchCount).toBe(1);

    await openMoreTool(page, /Pengaturan & Cadangan/);
    const diagnostic = page.locator('[aria-labelledby="transaction-diagnostic-title"]');
    await expect(diagnostic.getByText("Tersimpan & terverifikasi")).toBeVisible();
    await expect(diagnostic.getByText("Semua event transaksi cocok dengan ledger server.")).toBeVisible();
    await expect(diagnostic.getByText("Jumlah event")).toBeVisible();
    await expect(diagnostic.getByRole("status")).toHaveAttribute("aria-live", "polite");
    await expect(diagnostic).not.toContainText("playwright-preview-owner-key");
    await expect(diagnostic).not.toContainText("indomie");

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(diagnostic).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Diagnostik transaksi");
      const columnCount = await diagnostic.locator(".transaction-diagnostic-grid").evaluate(
        element => getComputedStyle(element).gridTemplateColumns.split(" ").length
      );
      expect(columnCount, `diagnostic metric columns at ${width}px`).toBe(width >= 760 ? 3 : 2);
    }

    await page.reload();
    await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
    await page.getByRole("button", { name: "Catat Belanja" }).first().click();
    await page.getByRole("button", { name: "Ubah Indomie Goreng", exact: true }).click();
    await expect(page.getByText("+40 pcs · modal Rp2.400/pcs")).toBeVisible();

    expect(ledger.events.filter((event) => event.kind === "purchase")).toHaveLength(1);
    expect(ledger.events.filter((event) => event.kind === "stock_movement")).toHaveLength(1);
  });

  test("recovers an ambiguous response after the mock server already committed the batch", async ({ page }) => {
    const ledger = await installMockWorker(page, { dropNextResponseAfterCommit: true });
    await logInAndOpenPurchase(page);

    await page.getByRole("button", { name: "Simpan semua" }).click();

    // The toast is transient. Prove the recovery read completed and the owner
    // session remained usable on the still-open purchase screen before reload.
    await expect.poll(() => ledger.recoveryReads).toBe(1);
    await expect(page.getByRole("heading", { name: "Catat Belanja" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toHaveCount(0);
    expect(ledger.batchAttempts).toBe(1);
    expect(ledger.committedBatchCount).toBe(1);
    expect(ledger.events.filter((event) => event.kind === "purchase")).toHaveLength(1);
    expect(ledger.events.filter((event) => event.kind === "stock_movement")).toHaveLength(1);

    await openMoreTool(page, /Pengaturan & Cadangan/);
    const diagnostic = page.locator('[aria-labelledby="transaction-diagnostic-title"]');
    await expect(diagnostic.getByText("Tersimpan & terverifikasi")).toBeVisible();
    await expect(diagnostic.getByText("Respons simpan gagal diterima, tetapi seluruh event cocok dengan ledger server.")).toBeVisible();
    await expect(diagnostic.getByText("DATABASE_OPERATION_FAILED")).toBeVisible();
    await expect(diagnostic).not.toContainText("playwright-preview-owner-key");
    await expect(diagnostic).not.toContainText("indomie");

    await page.reload();
    await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
    await page.getByRole("button", { name: "Catat Belanja" }).first().click();
    await page.getByRole("button", { name: "Ubah Indomie Goreng", exact: true }).click();
    await expect(page.getByText("+40 pcs · modal Rp2.400/pcs")).toBeVisible();
    expect(ledger.events.filter((event) => event.kind === "purchase")).toHaveLength(1);
  });
});


async function logInOwner(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toBeVisible();
  await page.getByLabel("Kunci akses pemilik").fill("playwright-preview-owner-key");
  await page.getByRole("button", { name: "Masuk ke TOKO SAKALA" }).click();
  await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
}

async function navigatePrimary(page: Page, desktopName: string, mobileName: string) {
  const desktopButton = page.locator(".desktop-rail").getByRole("button", { name: desktopName, exact: true });
  if (await desktopButton.isVisible()) {
    await desktopButton.click();
    return;
  }
  await page.locator(".dock-wrapper").getByRole("button", { name: mobileName, exact: true }).click();
}

async function openMoreTool(page: Page, toolName: RegExp) {
  await navigatePrimary(page, "Semua Alat", "Lainnya");
  await page.getByRole("button", { name: toolName }).click();
}

async function expectNoHorizontalOverflow(page: Page, width: number, screenName: string) {
  const geometry = await page.evaluate(() => {
    const offenders = Array.from(document.querySelectorAll("body *"))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id || "",
          className: typeof element.className === "string" ? element.className : "",
          left: Math.round(rect.left * 100) / 100,
          right: Math.round(rect.right * 100) / 100,
          width: Math.round(rect.width * 100) / 100,
          scrollWidth: (element as HTMLElement).scrollWidth,
        };
      })
      .filter((item) => item.right > window.innerWidth + 0.5 || item.left < -0.5)
      .sort((a, b) => b.right - a.right)
      .slice(0, 8);
    return {
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      viewport: window.innerWidth,
      offenders,
    };
  });
  expect(geometry.viewport, `${screenName}: viewport width`).toBe(width);
  expect(geometry.document, `${screenName}: document horizontal overflow; offenders=${JSON.stringify(geometry.offenders)}`).toBeLessThanOrEqual(width);
  expect(geometry.body, `${screenName}: body horizontal overflow`).toBeLessThanOrEqual(width);
}

test.describe("P1 authenticated screen QA — mocked Worker, no Neon writes", () => {
  test("all nine P1 destinations remain usable without horizontal overflow at every target width", async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await installMockWorker(page);
    await logInOwner(page);

    const widths = [320, 360, 390, 430, 768, 1024, 1280, 1440];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });

      // 1. Beranda
      await navigatePrimary(page, "Beranda", "Beranda");
      await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Beranda");

      // 2. Belanja
      await navigatePrimary(page, "Catat Belanja", "Catat Belanja");
      await expect(page.getByRole("heading", { name: "Catat Belanja", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: /Pilih barang/ })).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Belanja");

      // 3. Cek stok
      await navigatePrimary(page, "Cek Sisa Stok", "Stok");
      await expect(page.getByRole("heading", { name: "Cek Sisa Stok", exact: true })).toBeVisible();
      await expect(page.getByRole("progressbar", { name: /Kemajuan audit/ })).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Cek stok");

      // 4. Barang rusak — modal launched from the stock screen
      await page.getByRole("button", { name: /Catat barang rusak/i }).click();
      const damageDialog = page.getByRole("dialog", { name: "Catat Barang Rusak" });
      await expect(damageDialog).toBeVisible();
      await expect(damageDialog.getByLabel("Pilih Barang yang Rusak")).toBeVisible();
      await expect(damageDialog.getByRole("button", { name: /Pecah \/ Rusak/ })).toHaveAttribute("aria-pressed", "true");
      await expectNoHorizontalOverflow(page, width, "Barang rusak");
      await damageDialog.getByRole("button", { name: "Tutup dialog" }).click();
      await expect(damageDialog).toHaveCount(0);

      // 5. Setoran
      await navigatePrimary(page, "Setoran Karyawan", "Setoran");
      await expect(page.getByRole("heading", { name: /Setoran ke-/ })).toBeVisible();
      await expect(page.getByText("Seharusnya diserahkan", { exact: true })).toBeVisible();
      await expect(page.getByText("Uang diterima", { exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Setoran");

      // 6. Biaya dan pemasukan
      await openMoreTool(page, /Biaya & Pemasukan Toko/);
      await expect(page.getByRole("heading", { name: "Biaya & Pemasukan", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Pemasukan Lain", exact: true }).click();
      await expect(page.getByRole("button", { name: /Catat Pemasukan Baru/ })).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Biaya dan pemasukan");

      // 7. Laporan dan penutupan periode
      await openMoreTool(page, /Laporan Keuangan/);
      await expect(page.getByRole("heading", { name: "Laporan Keuangan", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Penutupan Periode", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Koreksi dari Periode Sebelumnya", exact: true })).toBeVisible();
      const monthPeriod = page.getByRole("button", { name: "Bulan", exact: true });
      await expect(page.getByRole("button", { name: "Hari", exact: true })).toHaveAttribute("aria-pressed", "true");
      await monthPeriod.click();
      await expect(monthPeriod).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText(/Rentang terpilih:/)).toBeVisible();
      await page.getByRole("button", { name: "Hari", exact: true }).click();
      await expect(page.getByRole("button", { name: "Hari", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expectNoHorizontalOverflow(page, width, "Laporan dan penutupan periode");

      // 8. Koreksi dan riwayat
      await openMoreTool(page, /Riwayat Catatan/);
      await expect(page.getByRole("heading", { name: "Riwayat Catatan", exact: true })).toBeVisible();
      const tableView = page.getByRole("button", { name: "Tabel", exact: true });
      await tableView.click();
      await expect(tableView).toHaveAttribute("aria-pressed", "true");
      const cardView = page.getByRole("button", { name: "Kartu", exact: true });
      await cardView.click();
      await expect(cardView).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText("Belum ada catatan")).toBeVisible();
      await expectNoHorizontalOverflow(page, width, "Koreksi dan riwayat");

      // 9. Katalog produk
      await openMoreTool(page, /Katalog Produk/);
      await expect(page.getByRole("heading", { name: /Katalog Produk/ })).toBeVisible();
      const catalogSearch = page.getByRole("searchbox", { name: "Cari produk di katalog" });
      await expect(catalogSearch).toBeVisible();
      await catalogSearch.fill("produk-qa-tidak-ada");
      await expect(page.getByText("Produk tidak ditemukan")).toBeVisible();
      await page.getByRole("button", { name: "Reset pencarian", exact: true }).click();
      await expect(page.getByText("Produk tidak ditemukan")).toHaveCount(0);
      const eggs = page.locator(".ledger-row-luxury").filter({ hasText: "Telur Ayam Negeri" });
      await expect(eggs.locator(".product-info-meta")).toHaveText(/^Makanan · Kg/);
      await expect(eggs).toContainText("/Kg");
      await expectNoHorizontalOverflow(page, width, "Katalog produk");

      // Save visual evidence at one phone and one desktop width only.
      if (width === 390 || width === 1280) {
        await navigatePrimary(page, "Beranda", "Beranda");
        await page.screenshot({ path: testInfo.outputPath(`p1-beranda-${width}.png`), fullPage: true });
        await navigatePrimary(page, "Catat Belanja", "Catat Belanja");
        await page.screenshot({ path: testInfo.outputPath(`p1-belanja-${width}.png`), fullPage: true });
        await navigatePrimary(page, "Cek Sisa Stok", "Stok");
        await page.screenshot({ path: testInfo.outputPath(`p1-stok-${width}.png`), fullPage: true });
        await navigatePrimary(page, "Setoran Karyawan", "Setoran");
        await page.screenshot({ path: testInfo.outputPath(`p1-setoran-${width}.png`), fullPage: true });
        await openMoreTool(page, /Biaya & Pemasukan Toko/);
        await page.screenshot({ path: testInfo.outputPath(`p1-biaya-${width}.png`), fullPage: true });
        await openMoreTool(page, /Laporan Keuangan/);
        await page.screenshot({ path: testInfo.outputPath(`p1-laporan-${width}.png`), fullPage: true });
        await openMoreTool(page, /Riwayat Catatan/);
        await page.screenshot({ path: testInfo.outputPath(`p1-riwayat-${width}.png`), fullPage: true });
        await openMoreTool(page, /Katalog Produk/);
        await page.screenshot({ path: testInfo.outputPath(`p1-katalog-${width}.png`), fullPage: true });
      }
    }
  });
});
