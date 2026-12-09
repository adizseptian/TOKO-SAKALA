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

const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR42mP8z8AARAwMjIwgAA8JAQHBm/4GAAAAAElFTkSuQmCC";

async function setupAuthenticatedMockStore(page: Page, capturedBatches: Array<Record<string, unknown>>) {
  let currentSeq = 1;
  const events: StoredMockEvent[] = [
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

  await page.route("**/api/receipt-ocr", async (route) => {
    const req = route.request();
    const payload = req.postDataJSON() as { mode: "image" | "text"; text?: string };
    if (payload.mode === "image") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          provider: "gemini",
          supplierName: "Agen Berkah Jaya",
          receiptDate: "2026-12-08",
          grandTotal: 75_000,
          items: [
            {
              rawName: "Teh Pucuk Harum 1 dus",
              cleanName: "Teh Pucuk Harum",
              suggestedCategory: "Minuman",
              packagingUnit: "Dus",
              jumlahKemasanDibeli: 1,
              isiPerKemasanPcs: null,
              isPackSizeExplicit: false,
              modalPerKemasan: 75_000,
              rowSubtotal: 75_000,
              confidence: "HIGH",
            },
          ],
        }),
      });
      return;
    }

    // Trigger Layer 2 local parser for text mode just like unconfigured Gemini fallback
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, error: "GEMINI_API_KEY_NOT_CONFIGURED" }),
    });
  });
}

test.describe("TOKO SAKALA Baca Nota / Receipt OCR E2E", () => {
  test("Catat -> Baca Nota WA fallback parser + math sanity + atomic save without binary data", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const capturedBatches: Array<Record<string, unknown>> = [];

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      if (text.includes("websocket") || text.includes("WebSocket") || text.includes("503 (Service Unavailable)")) {
        return;
      }
      consoleErrors.push(text);
    });
    page.on("pageerror", (err) => {
      if (err.message.includes("WebSocket") || err.message.includes("websocket")) return;
      pageErrors.push(err.message);
    });

    await setupAuthenticatedMockStore(page, capturedBatches);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // Open Catat sheet via dock center CTA
    await page.getByRole("button", { name: "Catat" }).click();
    await expect(page.getByRole("button", { name: /Baca Nota \/ Struk/ })).toBeVisible();
    await page.getByRole("button", { name: /Baca Nota \/ Struk/ }).click();

    await expect(page.getByRole("heading", { name: "Baca Nota / Struk Belanja" })).toBeVisible();
    await page.getByRole("button", { name: "Tempel Teks / WA" }).click();
    await page.getByLabel("Tempel teks nota / rincian WhatsApp supplier").fill(
      [
        "Toko Grosir Maju",
        "Indomie Goreng 2 dsn @112.000 = 230.000",
        "Chitato Sapi Panggang 1 rcg @18.000 = 18.000",
        "Total: Rp 248.000",
      ].join("\n"),
    );
    await page.getByRole("button", { name: "Proses Teks Nota" }).click();

    await expect(page.getByRole("heading", { name: "Tinjauan & Edit Nota Belanja" })).toBeVisible();
    await expect(page.getByText("Pembaca Offline").first()).toBeVisible();
    await expect(page.getByText("Periksa angka").first()).toBeVisible();

    // Select mandatory source money
    await page.getByRole("button", { name: /Uang Laci Kasir/ }).click();

    // Fill selling price for newly detected product #2
    const sellInputs = page.getByPlaceholder("Wajib isi kasir");
    await expect(sellInputs).toHaveCount(1);
    await sellInputs.fill("2500");

    // Atomic save
    await page.getByRole("button", { name: "Simpan Belanja & Produk Baru" }).click();

    await expect.poll(() => capturedBatches.length).toBe(1);
    const serialized = JSON.stringify(capturedBatches[0]);
    expect(serialized).not.toContain("image/webp");
    expect(serialized).not.toContain("data:image");
    expect(serialized).toContain("Chitato Sapi Panggang");
    expect(serialized).toContain("Toko Grosir Maju");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("P1 & P2: SearchableCombobox Restock sync, duplicate warning inline, dan editable supplier/tanggal nota", async ({ page }) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    await setupAuthenticatedMockStore(page, capturedBatches);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // 1. Buka Baca Nota -> Tempel teks format ringkas 2x112000 & @18.5k
    await page.getByRole("button", { name: "Catat" }).click();
    await page.getByRole("button", { name: /Baca Nota \/ Struk/ }).click();
    await page.getByRole("button", { name: "Tempel Teks / WA" }).click();
    await page.getByLabel("Tempel teks nota / rincian WhatsApp supplier").fill(
      [
        "Agen Sembako Nusantara",
        "Chitato Keju 2x18.5k",
      ].join("\n"),
    );
    await page.getByRole("button", { name: "Proses Teks Nota" }).click();

    await expect(page.getByRole("heading", { name: "Tinjauan & Edit Nota Belanja" })).toBeVisible();
    await expect(page.getByText("Pembaca Offline").first()).toBeVisible();
    // Verifikasi hasil parsing 2x18.5k -> qty 2, modal Rp 18.500, nama bersih tanpa "2"
    await expect(page.locator("input[id^='rcpt-name-']").first()).toHaveValue("Chitato Keju");
    await expect(page.locator("input[id^='rcpt-cost-']").first()).toHaveValue("Rp 18.500");

    // 2. Uji peringatan duplikasi nama produk secara inline di kartu item & 1-tap Pindah ke Restock
    await page.locator("input[id^='rcpt-name-']").first().fill("Indomie Goreng");
    await expect(page.getByText(/Produk "Indomie Goreng" sudah ada di katalog/)).toBeVisible();
    await page.getByRole("button", { name: /Pindah ke Restock \(Indomie Goreng\)/ }).click();

    // Setelah pindah ke RESTOCK: SearchableCombobox terisi + isi kemasan otomatis sinkron ke 40 pcs (Dus)
    const restockTrigger = page.getByRole("button", { name: /Pilih Produk Katalog baris 1/ });
    await expect(restockTrigger).toBeVisible();
    await expect(restockTrigger).toContainText("Indomie Goreng");
    await expect(page.getByLabel("Isi per kemasan pcs baris 1")).toHaveValue("40");

    // Buka SearchableCombobox untuk memilih ulang katalog Indomie Goreng
    await restockTrigger.click();
    await expect(page.getByRole("heading", { name: /Pilih Produk Katalog \(Baris #1\)/ })).toBeVisible();
    await page.getByPlaceholder("Cari nama atau kategori barang...").fill("Indomie");
    await page.getByRole("option", { name: /Indomie Goreng/ }).click();
    await expect(restockTrigger).toContainText("Indomie Goreng");

    // Tutup Baca Nota sheet agar lanjut uji form Tambah Produk Baru
    await page.getByRole("button", { name: "Tutup", exact: true }).click();

    // 3. Buka Tambah Produk Baru -> Foto nota -> Verifikasi AI Gemini badge + Supplier & Tanggal Nota bisa diedit
    await page.getByRole("button", { name: "Catat" }).click();
    await page.getByRole("button", { name: "Produk Baru" }).click();
    await expect(page.getByRole("heading", { name: "Tambah Produk Baru" })).toBeVisible();

    const cameraInput = page.getByLabel("Ambil foto nota langsung dari kamera");
    await cameraInput.setInputFiles({
      name: "nota.png",
      mimeType: "image/png",
      buffer: Buffer.from(SAMPLE_PNG_BASE64, "base64"),
    });

    await expect(page.getByText("AI Gemini").first()).toBeVisible();
    await expect(page.locator("#np-receipt-supplier")).toHaveValue("Agen Berkah Jaya");
    await expect(page.locator("#np-receipt-date")).toHaveValue("2026-12-08");

    // Edit supplier & tanggal nota langsung di form Tambah Produk Baru
    await page.locator("#np-receipt-supplier").fill("Agen Berkah Baru");
    await page.locator("#np-receipt-date").fill("2026-12-07");

    // Lengkapi harga jual & sumber dana lalu simpan
    await page.locator("#np-sell").fill("4000");
    await page.getByRole("button", { name: /Uang Laci Kasir/ }).click();
    await page.getByRole("button", { name: /Simpan Produk \(\+24 pcs\)/ }).click();

    await expect.poll(() => capturedBatches.length).toBe(1);
    const savedText = JSON.stringify(capturedBatches[0]);
    expect(savedText).toContain("Agen Berkah Baru");
    expect(savedText).toContain("2026-12-07");
  });

  test("Tambah Produk Baru -> Isi dari Nota foto (WebP RAM-only + Buang + responsive widths)", async ({ page }) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    await setupAuthenticatedMockStore(page, capturedBatches);
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/");

    // Open Catat -> Produk Baru
    await page.getByRole("button", { name: "Catat" }).click();
    await page.getByRole("button", { name: "Produk Baru" }).click();

    await expect(page.getByRole("heading", { name: "Tambah Produk Baru" })).toBeVisible();
    await expect(page.getByText("Isi dari Nota / Struk")).toBeVisible();

    // Verify dedicated rear camera input uses capture="environment" while gallery input does not
    const cameraInput = page.getByLabel("Ambil foto nota langsung dari kamera");
    await expect(cameraInput).toHaveAttribute("capture", "environment");
    const fileInput = page.getByLabel("Pilih atau foto nota belanja");
    await expect(fileInput).not.toHaveAttribute("capture", "environment");

    // Upload image via camera input -> compresses to WebP -> hits mocked Gemini single-new-item response
    await cameraInput.setInputFiles({
      name: "nota.png",
      mimeType: "image/png",
      buffer: Buffer.from(SAMPLE_PNG_BASE64, "base64"),
    });

    await expect(page.getByText(/Foto Sementara/)).toBeVisible();
    await expect(page.getByText("AI Gemini").first()).toBeVisible();
    await expect(page.locator("#np-name")).toHaveValue("Teh Pucuk Harum");
    await expect(page.locator("#np-receipt-supplier")).toHaveValue("Agen Berkah Jaya");
    await expect(page.getByText("Isi kemasan tidak tertulis di nota — cek angka ini")).toBeVisible();
    await expect(page.getByText("Isi harga jual eceran")).toBeVisible();

    // Rotate 90 deg and switch to natural color from RAM without re-uploading file
    await expect(page.getByRole("button", { name: "Putar 90°" })).toBeVisible();
    await page.getByRole("button", { name: "Putar 90°" }).click();
    await expect(page.getByText(/Foto Sementara/)).toBeVisible();
    await page.getByRole("button", { name: "Coba Warna Asli" }).click();
    await expect(page.getByRole("button", { name: "Mode Hitam-Putih" })).toBeVisible();

    // Discard ephemeral photo from RAM manually
    await page.getByRole("button", { name: "Buang foto nota sementara" }).click();
    await expect(page.getByText(/Foto Sementara/)).toHaveCount(0);

    // Check responsive geometry & 44px touch targets across all 7 required widths while sheet is open
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const metrics = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const pasteBtn = Array.from(document.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Tempel Teks / WA"),
        );
        const pasteBox = pasteBtn?.getBoundingClientRect();
        const backdropUsed = Array.from(document.querySelectorAll("*")).some((el) => {
          const style = getComputedStyle(el);
          return style.backdropFilter !== "none" && style.backdropFilter !== "";
        });
        return {
          overflow,
          btnHeight: pasteBox?.height ?? 0,
          backdropUsed,
        };
      });
      expect(metrics.overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
      expect(metrics.btnHeight, `button height at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(metrics.backdropUsed, `backdrop-filter prohibition at ${width}px`).toBe(false);
    }
  });

  test("Master Upgrade: File Excel/CSV 0-token upload, shorthand Kalikan x1.000 button, dan Barang bonus Rp 0", async ({ page }) => {
    const capturedBatches: Array<Record<string, unknown>> = [];
    await setupAuthenticatedMockStore(page, capturedBatches);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.getByRole("button", { name: "Catat" }).click();
    await page.getByRole("button", { name: /Baca Nota \/ Struk/ }).click();
    await expect(page.getByRole("heading", { name: "Baca Nota / Struk Belanja" })).toBeVisible();

    // Unggah dokumen CSV 0-token langsung (tanpa panggilan API cloud)
    const docInput = page.getByLabel("Pilih file faktur Excel, PDF, atau Word");
    await docInput.setInputFiles({
      name: "nota-agen.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        [
          "Agen Grosir Sejahtera",
          "INDM GRG,2 dsn,@ 112,224",
          "Aqua 600ml,1 dsn,F.O.C",
        ].join("\n"),
        "utf8",
      ),
    });

    await expect(page.getByRole("heading", { name: "Tinjauan & Edit Nota Belanja" })).toBeVisible();
    await expect(page.getByText("Pembaca Offline").first()).toBeVisible();
    await expect(page.locator("input[id^='rcpt-name-']").first()).toHaveValue("Indomie Goreng");

    // Verifikasi shorthand < 500 memunculkan tombol 1-tap Kalikan x 1.000
    const thousandsBtn = page.getByRole("button", { name: "Kalikan × 1.000" });
    await expect(thousandsBtn).toBeVisible();
    const btnRect = await thousandsBtn.boundingBox();
    expect(btnRect?.height ?? 0).toBeGreaterThanOrEqual(44);
    await thousandsBtn.click();

    await expect(page.locator("input[id^='rcpt-cost-']").first()).toHaveValue("Rp 112.000");

    // Verifikasi item #2 F.O.C tampil sebagai Barang Bonus / Gratis (Rp 0)
    await expect(page.getByText("Barang Bonus / Gratis (Rp 0)").first()).toBeVisible();
    await expect(page.getByText("Rp 0/pcs (Bonus)")).toBeVisible();

    // Isi harga jual untuk Aqua 600ml baru & pilih sumber dana lalu simpan
    await page.getByPlaceholder("Wajib isi kasir").fill("3000");
    await page.getByRole("button", { name: /Uang Laci Kasir/ }).click();
    await page.getByRole("button", { name: "Simpan Belanja & Produk Baru" }).click();

    await expect.poll(() => capturedBatches.length).toBe(1);
    const savedText = JSON.stringify(capturedBatches[0]);
    expect(savedText).toContain("Agen Grosir Sejahtera");
    expect(savedText).toContain("Aqua 600ml");
  });
});
