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
    // session remained usable before verifying the committed state after reload.
    await expect.poll(() => ledger.recoveryReads).toBe(1);
    await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Akses Pemilik TOKO SAKALA" })).toHaveCount(0);
    expect(ledger.batchAttempts).toBe(1);
    expect(ledger.committedBatchCount).toBe(1);
    expect(ledger.events.filter((event) => event.kind === "purchase")).toHaveLength(1);
    expect(ledger.events.filter((event) => event.kind === "stock_movement")).toHaveLength(1);

    await page.reload();
    await expect(page.getByRole("heading", { name: /Halo, Juragan/ })).toBeVisible();
    await page.getByRole("button", { name: "Catat Belanja" }).first().click();
    await page.getByRole("button", { name: "Ubah Indomie Goreng", exact: true }).click();
    await expect(page.getByText("+40 pcs · modal Rp2.400/pcs")).toBeVisible();
    expect(ledger.events.filter((event) => event.kind === "purchase")).toHaveLength(1);
  });
});
