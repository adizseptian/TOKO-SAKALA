import { afterEach, describe, expect, it, vi } from 'vitest';
import { runStoreFinancialEngine } from '@/engine/v1/engineBridge';
import { createDefaultPayload, type TokoSakalaPayload } from '@/storage';
import {
  cleanupReceiptDraft,
  computeProportionalDimensions,
  getActiveReceiptObjectUrlCount,
  registerEphemeralObjectUrl,
  type ReceiptImageDraft,
} from '@/utils/receiptImageOptimizer';
import {
  buildReceiptReviewDraft,
  buildReceiptSavePayload,
  computeDraftGrandTotalMismatch,
  computeModalPerPcsWithCore,
  computeRowMathMismatch,
  mapReceiptCategory,
  normalizeReceiptPackaging,
  parseReceiptText,
} from '@/utils/receiptParser';
import { ThinkingLevel } from '@google/genai';
import { ReceiptOcrRequestSchema } from '../../apps/server/src/contracts';
import {
  analyzeReceiptWithGemini,
  checkReceiptOcrRateLimit,
  getThinkingConfigForModel,
  ReceiptOcrUpstreamError,
  resetReceiptOcrRateLimitsForTest,
} from '../../apps/server/src/receiptOcr';

describe('TOKO SAKALA Baca Nota / Receipt OCR & Parser', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('memetakan item baru tepat ke 6 kategori resmi aplikasi', () => {
    expect(mapReceiptCategory('INDM GRG 85G')).toBe('Makanan');
    expect(mapReceiptCategory('Aqua Gelas 220ml')).toBe('Minuman');
    expect(mapReceiptCategory('Chitato Sapi Panggang')).toBe('Snack');
    expect(mapReceiptCategory('Kopi Kapal Api Special')).toBe('Seduhan');
    expect(mapReceiptCategory('Gudang Garam Surya 16')).toBe('Rokok');
    expect(mapReceiptCategory('Sabun Cuci Piring Mama')).toBe('Lainnya');
  });

  it('menormalisasikan singkatan nota ke 7 klasifikasi kemasan baku & flag isi per kemasan', () => {
    expect(normalizeReceiptPackaging('dsn')).toEqual({
      preset: 'Dus',
      unitLabel: 'Dus',
      isiPerKemasanPcs: 24,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('pak')).toEqual({
      preset: 'Pack',
      unitLabel: 'Pack',
      isiPerKemasanPcs: 12,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('slop')).toEqual({
      preset: 'Pack',
      unitLabel: 'Pack',
      isiPerKemasanPcs: 12,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('lsn')).toEqual({
      preset: 'Pack',
      unitLabel: 'Pack',
      isiPerKemasanPcs: 12,
      needsPackSizeCheck: false,
    });
    expect(normalizeReceiptPackaging('tpl')).toMatchObject({
      preset: 'Toples',
      isiPerKemasanPcs: 20,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('rcg')).toMatchObject({
      preset: 'Renceng',
      isiPerKemasanPcs: 10,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('bal')).toMatchObject({
      preset: 'Ball',
      isiPerKemasanPcs: 10,
      needsPackSizeCheck: true,
    });
    expect(normalizeReceiptPackaging('krtn', 40, true)).toEqual({
      preset: 'Karton',
      unitLabel: 'Karton',
      isiPerKemasanPcs: 40,
      needsPackSizeCheck: false,
    });
    expect(normalizeReceiptPackaging('btl')).toEqual({
      preset: 'Eceran (1 pcs)',
      unitLabel: 'Pcs',
      isiPerKemasanPcs: 1,
      needsPackSizeCheck: false,
    });
  });

  it('mem-parsing teks nota WhatsApp / POS Indonesia dan menghitung Modal per pcs via core', () => {
    const sampleWa = [
      'Toko Grosir Sumber Rejeki',
      'Tgl: 2026-12-08',
      'INDM MIE GRG 2 dsn @112.000 = 224.000',
      'KPL API SACHET 3 rcg isi 10 @12.000 = 36.000',
      'Total: Rp 260.000',
    ].join('\n');

    const parsed = parseReceiptText(sampleWa);
    expect(parsed.supplierName).toBe('Toko Grosir Sumber Rejeki');
    expect(parsed.receiptDate).toBe('2026-12-08');
    expect(parsed.grandTotal).toBe(260_000);
    expect(parsed.items).toHaveLength(2);

    const waShorthand = parseReceiptText([
      'Agen Kopi Jaya',
      'Kopi Kapal Api 3 rcg @12rb = 36rb',
      'Chitato 2 pak @18.5k',
      'Indomie Goreng 2x112000',
      'Teh Pucuk Harum 2x18.5k',
      'Wafer Tango 1 pak 1.250rb',
      'Total: 260rb',
    ].join('\n'));
    expect(waShorthand.items[0].modalPerKemasan).toBe(12_000);
    expect(waShorthand.items[0].rowSubtotal).toBe(36_000);
    expect(waShorthand.items[1].modalPerKemasan).toBe(18_500);
    expect(waShorthand.items[1].rowSubtotal).toBe(37_000);
    expect(waShorthand.items[2].cleanName).toBe('Indomie Goreng');
    expect(waShorthand.items[2].jumlahKemasanDibeli).toBe(2);
    expect(waShorthand.items[2].modalPerKemasan).toBe(112_000);
    expect(waShorthand.items[2].rowSubtotal).toBe(224_000);
    expect(waShorthand.items[3].cleanName).toBe('Teh Pucuk Harum');
    expect(waShorthand.items[3].jumlahKemasanDibeli).toBe(2);
    expect(waShorthand.items[3].modalPerKemasan).toBe(18_500);
    expect(waShorthand.items[3].rowSubtotal).toBe(37_000);
    expect(waShorthand.items[4].modalPerKemasan).toBe(1_250_000);
    expect(waShorthand.grandTotal).toBe(260_000);

    const calc = computeModalPerPcsWithCore(112_000, 40, 3_500);
    expect(calc.modalPerPcs).toBe(2_800);
    expect(calc.unitProfit).toBe(700);
  });

  it('mendeteksi selisih hitungan baris & grand total untuk label Periksa angka', () => {
    const mismatch = computeRowMathMismatch(2, 50_000, 125_000);
    expect(mismatch).toContain('Hitungan 2 × Rp 50.000 = Rp 100.000');

    const ok = computeRowMathMismatch(2, 50_000, 100_000);
    expect(ok).toBeNull();

    const draft = buildReceiptReviewDraft(
      {
        provider: 'text',
        supplierName: 'Grosir',
        receiptDate: '2026-12-08',
        grandTotal: 150_000,
        items: [
          {
            rawName: 'Teh Pucuk 1 dus 72000',
            cleanName: 'Teh Pucuk',
            packagingUnit: 'dus',
            jumlahKemasanDibeli: 1,
            isiPerKemasanPcs: 24,
            isPackSizeExplicit: true,
            modalPerKemasan: 72_000,
            rowSubtotal: 72_000,
          },
        ],
      },
      [],
    );
    expect(computeDraftGrandTotalMismatch(draft.items, draft.grandTotalNota)).toBe(true);
  });

  it('menyimpan keranjang nota campuran (Produk Baru + Restok Katalog) secara atomik dan kompatibel dengan Moving Average engine', () => {
    const existingPayload: TokoSakalaPayload = {
      ...createDefaultPayload(),
      products: [
        {
          id: 'prod-indomie',
          name: 'Indomie Goreng',
          category: 'Makanan',
          unit: 'Dus (40 pcs)',
          packSize: 40,
          costPerPack: 110_000,
          sellingPricePerUnit: 3_500,
          icon: '🍜',
          active: true,
        },
      ],
    };

    const draft = buildReceiptReviewDraft(
      {
        provider: 'text',
        supplierName: 'Toko Jaya',
        receiptDate: '2026-12-08',
        grandTotal: 296_000,
        items: [
          {
            rawName: 'Indomie Goreng 2 dus @112.000',
            cleanName: 'Indomie Goreng',
            packagingUnit: 'dus',
            jumlahKemasanDibeli: 2,
            isiPerKemasanPcs: 40,
            isPackSizeExplicit: true,
            modalPerKemasan: 112_000,
            rowSubtotal: 224_000,
          },
          {
            rawName: 'Teh Pucuk 350ml 1 dus @72.000',
            cleanName: 'Teh Pucuk 350ml',
            suggestedCategory: 'Minuman',
            packagingUnit: 'dus',
            jumlahKemasanDibeli: 1,
            isiPerKemasanPcs: 24,
            isPackSizeExplicit: true,
            modalPerKemasan: 72_000,
            rowSubtotal: 72_000,
          },
        ],
      },
      existingPayload.products,
    );

    expect(draft.items[0].mode).toBe('RESTOCK');
    expect(draft.items[0].matchedProductId).toBe('prod-indomie');
    expect(draft.items[1].mode).toBe('NEW_PRODUCT');
    expect(draft.items[1].hargaJualPerPcs).toBeNull();

    // Wajib pilih sumber dana terlebih dahulu
    expect(() =>
      buildReceiptSavePayload({
        draft,
        currentPayload: existingPayload,
        catalog: existingPayload.products,
        occurredAtIso: '2026-12-08T09:00:00.000Z',
      }),
    ).toThrow('SOURCE_MONEY_REQUIRED');

    // Wajib isi Harga Jual (Rp/pcs) untuk produk baru
    draft.sourceMoney = 'SETORAN';
    expect(() =>
      buildReceiptSavePayload({
        draft,
        currentPayload: existingPayload,
        catalog: existingPayload.products,
        occurredAtIso: '2026-12-08T09:00:00.000Z',
      }),
    ).toThrow(/MISSING_SELLING_PRICE/);

    draft.items[1].hargaJualPerPcs = 4_000;
    const saved = buildReceiptSavePayload({
      draft,
      currentPayload: existingPayload,
      catalog: existingPayload.products,
      occurredAtIso: '2026-12-08T09:00:00.000Z',
    });

    expect(saved.newProductsCount).toBe(1);
    expect(saved.purchasesCount).toBe(2);
    expect(saved.totalPiecesAdded).toBe(2 * 40 + 24);
    expect(saved.totalCost).toBe(296_000);
    expect(saved.nextPayload.purchaseRecords).toHaveLength(2);
    expect(saved.nextPayload.stockMovements).toHaveLength(2);

    const engineCatalog = saved.nextPayload.products.map((p) => ({
      ...p,
      costPerPack: p.costPerPack ?? null,
    }));
    const engineSummary = runStoreFinancialEngine(
      saved.nextPayload,
      engineCatalog,
    );
    expect(engineSummary.stockByProduct.get('prod-indomie')?.availableUnits).toBe(80);
    expect(engineSummary.stockByProduct.get('prod-indomie')?.latestUnitCost).toBe(2_800);

    const newProd = saved.nextPayload.products.find((p) => p.name === 'Teh Pucuk 350ml');
    expect(newProd).toBeDefined();
    expect(newProd?.category).toBe('Minuman');
    expect(newProd?.sellingPricePerUnit).toBe(4_000);
    expect(engineSummary.stockByProduct.get(newProd!.id)?.availableUnits).toBe(24);
    expect(engineSummary.stockByProduct.get(newProd!.id)?.latestUnitCost).toBe(3_000);
  });

  it('menjalankan Opsi A Process & Discard: cleanupReceiptDraft mencabut Object URL dan membersihkan RAM', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost:3000/test-receipt-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const blob = new Blob(['test'], { type: 'image/webp' });
    const url = registerEphemeralObjectUrl(blob);
    expect(createSpy).toHaveBeenCalledWith(blob);
    expect(url).toBe('blob:http://localhost:3000/test-receipt-1');
    expect(getActiveReceiptObjectUrlCount()).toBeGreaterThanOrEqual(1);

    expect(computeProportionalDimensions(2400, 1200, 1200, 0)).toEqual({ width: 1200, height: 600 });
    expect(computeProportionalDimensions(2400, 1200, 1200, 90)).toEqual({ width: 1200, height: 2400 });

    const sourceBlob = new Blob(['raw'], { type: 'image/png' });
    const imageDraft: ReceiptImageDraft = {
      id: 'draft-1',
      mimeType: 'image/webp',
      rotationDeg: 0,
      grayscale: true,
      base64Data: 'dGVzdA==',
      blob,
      sourceBlob,
      previewObjectUrl: url,
      originalBytes: 10_000,
      compressedBytes: 4200,
      width: 800,
      height: 1100,
    };

    cleanupReceiptDraft(imageDraft);

    expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost:3000/test-receipt-1');
    expect(imageDraft.base64Data).toBe('');
    expect(imageDraft.blob).toBeNull();
    expect(imageDraft.sourceBlob).toBeNull();
    expect(imageDraft.previewObjectUrl).toBeNull();
    expect(getActiveReceiptObjectUrlCount()).toBe(0);
  });

  it('memvalidasi skema request /api/receipt-ocr, rate limiter kuota gratis, dan error tanpa GEMINI_API_KEY', async () => {
    const validText = ReceiptOcrRequestSchema.safeParse({
      mode: 'text',
      text: 'Indomie 2 dus 200000',
    });
    expect(validText.success).toBe(true);

    const oversizedImg = ReceiptOcrRequestSchema.safeParse({
      mode: 'image',
      mimeType: 'image/webp',
      imageBase64: 'A'.repeat(1_600_000),
    });
    expect(oversizedImg.success).toBe(false);

    resetReceiptOcrRateLimitsForTest();
    for (let i = 0; i < 12; i += 1) {
      expect(checkReceiptOcrRateLimit('127.0.0.1', 1000).allowed).toBe(true);
    }
    const blocked = checkReceiptOcrRateLimit('127.0.0.1', 1001);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    expect(getThinkingConfigForModel('gemini-4-hydrogen')).toEqual({
      thinkingLevel: ThinkingLevel.LOW,
    });
    expect(getThinkingConfigForModel('gemini-3.1-flash-lite')).toEqual({
      thinkingLevel: ThinkingLevel.MINIMAL,
    });

    vi.stubEnv('GEMINI_API_KEY', '');
    await expect(
      analyzeReceiptWithGemini({ mode: 'text', text: 'Indomie 2 dus' }),
    ).rejects.toMatchObject({
      status: 503,
      code: 'GEMINI_API_KEY_NOT_CONFIGURED',
    } satisfies Partial<ReceiptOcrUpstreamError>);
  });
});
