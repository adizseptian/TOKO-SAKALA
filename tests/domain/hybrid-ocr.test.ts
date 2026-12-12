import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildReceiptReviewDraft,
  parseReceiptText,
} from '@/utils/receiptParser';
import {
  OcrAdapterResponseSchema,
  ParsedReceiptDraftClientSchema,
  ReceiptSavePayloadContractSchema,
} from '@/utils/receiptSchemas';
import {
  normalizePpocrPayload,
  recognizeReceiptWithPpocrV5,
  reconstructOrderedReceiptLines,
  validatePpocrEndpointUrl,
} from '../../apps/server/src/ocr/ppocrClient';
import {
  parseOcrLinesToDraft,
} from '../../apps/server/src/ocr/receiptLineParser';
import {
  recognizeReceiptWithOcrSpace,
} from '../../apps/server/src/ocr/ocrSpaceFallbackClient';
import {
  mergeHybridCandidates,
  runHybridReceiptOcr,
} from '../../apps/server/src/ocr/hybridOrchestrator';

const SAMPLE_BASE64 = 'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';

describe('Hybrid OCR Pipeline (PP-OCRv5 Primary + Selective Free-Tier Fallback)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('menormalkan beragam format output PP-OCRv5 & menyusun baris kolom kiri-kanan', () => {
    // 1. PaddleOCR polygon results with split columns on same baseline
    const polyPayload = {
      results: [
        [[[10, 10], [180, 10], [180, 32], [10, 32]], ['TOKO GROSIR JAYA', 0.96]],
        [[[10, 60], [190, 60], [190, 82], [10, 82]], ['INDM MIE GRG 2 dsn', 0.91]],
        [[[220, 62], [360, 62], [360, 82], [220, 82]], ['@112.000 = 224.000', 0.89]],
      ],
    };
    const polyLines = normalizePpocrPayload(polyPayload);
    expect(polyLines).toHaveLength(3);
    const { orderedLines, joinedText } = reconstructOrderedReceiptLines(polyLines);
    expect(orderedLines).toHaveLength(2);
    expect(orderedLines[0].rawText).toBe('TOKO GROSIR JAYA');
    expect(orderedLines[1].rawText).toBe('INDM MIE GRG 2 dsn @112.000 = 224.000');
    expect(joinedText).toContain('INDM MIE GRG 2 dsn @112.000 = 224.000');

    // 2. { dt_boxes, rec_res } format
    const dtPayload = {
      dt_boxes: [
        [10, 10, 160, 30],
        [10, 50, 240, 70],
      ],
      rec_res: [
        ['Teh Pucuk 1 dus 72.000', 0.93],
        ['TOTAL Rp 72.000', 0.95],
      ],
    };
    const dtLines = normalizePpocrPayload(dtPayload);
    expect(dtLines).toHaveLength(2);
    expect(dtLines[0].rawText).toBe('Teh Pucuk 1 dus 72.000');
    expect(dtLines[0].confidence).toBe(0.93);

    // 3. SSRF protection on endpoint URL
    expect(validatePpocrEndpointUrl('http://169.254.169.254/latest/meta-data')).toBeNull();
    expect(validatePpocrEndpointUrl('http://metadata.google.internal/computeMetadata')).toBeNull();
    expect(validatePpocrEndpointUrl('https://ocr.example.com/v5/parse')?.hostname).toBe('ocr.example.com');
  });

  it('mem-parsing kasus nota sulit secara deterministik (3PCS @5.000, 2 x 12.500 = 25.000, baris terpisah, berat 85G vs 2KG)', () => {
    const draft = parseOcrLinesToDraft([
      { rawText: 'Agen Sembako Murah', confidence: 0.95 },
      { rawText: 'Tgl: 09/12/2026', confidence: 0.9 },
      { rawText: 'Aqua 600ml 3PCS @5.000', confidence: 0.92 },
      { rawText: 'Chitato Keju 2 x 12.500 = 25.000', confidence: 0.91 },
      { rawText: 'INDM GRG 85G', confidence: 0.88 },
      { rawText: '2 dsn @112.000 = 224.000', confidence: 0.89 },
      { rawText: 'Gula Pasir 2KG @15.000 = 30.000', confidence: 0.9 },
      { rawText: 'Susu Sachet 3 PCS', confidence: 0.88 },
      { rawText: '@4.500', confidence: 0.86 },
      { rawText: 'SUBTOTAL Rp 294.000', confidence: 0.95 },
      { rawText: 'TUNAI Rp 300.000', confidence: 0.95 },
      { rawText: 'KEMBALI Rp 6.000', confidence: 0.95 },
      { rawText: 'GRAND TOTAL Rp 294.000', confidence: 0.95 },
    ]);

    expect(draft.supplierName).toBe('Agen Sembako Murah');
    expect(draft.receiptDate).toBe('2026-12-09');
    expect(draft.grandTotal).toBe(294_000);
    expect(draft.items).toHaveLength(5);

    // 3PCS @5.000
    expect(draft.items[0].cleanName).toContain('Aqua');
    expect(draft.items[0].jumlahKemasanDibeli).toBe(3);
    expect(draft.items[0].modalPerKemasan).toBe(5_000);
    expect(draft.items[0].rowSubtotal).toBe(15_000);

    // 2 x 12.500 = 25.000
    expect(draft.items[1].cleanName).toContain('Chitato Keju');
    expect(draft.items[1].jumlahKemasanDibeli).toBe(2);
    expect(draft.items[1].modalPerKemasan).toBe(12_500);
    expect(draft.items[1].rowSubtotal).toBe(25_000);

    // Adjacent line merge + 85G weight preserved
    expect(draft.items[2].cleanName).toContain('85g');
    expect(draft.items[2].jumlahKemasanDibeli).toBe(2);
    expect(draft.items[2].modalPerKemasan).toBe(112_000);

    // 2KG @15.000 = 30.000
    expect(draft.items[3].cleanName).toContain('Gula Pasir');
    expect(draft.items[3].jumlahKemasanDibeli).toBe(2);
    expect(draft.items[3].modalPerKemasan).toBe(15_000);

    // Split qty line + @4.500 line
    expect(draft.items[4].jumlahKemasanDibeli).toBe(3);
    expect(draft.items[4].modalPerKemasan).toBe(4_500);
    expect(draft.items[4].rowSubtotal).toBe(13_500);

    // Client parseReceiptText parity for 3PCS @5.000 and split lines
    const clientParsed = parseReceiptText([
      'Toko Test',
      'Aqua 3PCS @5.000',
      'Susu Sachet 3 PCS',
      '@4.500',
    ].join('\n'));
    expect(clientParsed.items).toHaveLength(2);
    expect(clientParsed.items[0].jumlahKemasanDibeli).toBe(3);
    expect(clientParsed.items[0].modalPerKemasan).toBe(5_000);
    expect(clientParsed.items[1].jumlahKemasanDibeli).toBe(3);
    expect(clientParsed.items[1].modalPerKemasan).toBe(4_500);
  });

  it('menandai needsReview: true saat selisih hitung baris atau confidence rendah terdeteksi', () => {
    const draft = parseOcrLinesToDraft([
      { rawText: 'Teh Pucuk 2 dsn @70.000 = 190.000', confidence: 0.85 },
      { rawText: 'Oreo 1 pak @12.000 = 12.000', confidence: 0.42 },
    ]);
    expect(draft.items[0].needsReview).toBe(true);
    expect(draft.items[0].mathMismatchReason).toContain('Hitungan 2 × Rp 70.000');
    expect(draft.items[1].needsReview).toBe(true);
    expect(draft.items[1].confidence).toBe('LOW');
  });

  it('memakai PP-OCRv5 sebagai jalur utama tanpa memanggil fallback saat confidence & angka bersih', async () => {
    vi.stubEnv('PPOCR_ENDPOINT_URL', 'https://ppocr.internal.test/ocr');
    vi.stubEnv('PPOCR_CONFIDENCE_THRESHOLD', '0.65');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lines: [
            { text: 'Toko Makmur Jaya', confidence: 0.94 },
            { text: 'Indomie Goreng 2 dsn @112.000 = 224.000', confidence: 0.91 },
            { text: 'Total Rp 224.000', confidence: 0.95 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const fallbackSpy = vi.fn();

    const result = await runHybridReceiptOcr(
      { mode: 'image', mimeType: 'image/webp', imageBase64: SAMPLE_BASE64 },
      { analyzeFreeTierVision: fallbackSpy },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fallbackSpy).not.toHaveBeenCalled();
    expect(result.extractionSource).toBe('ppocrv5');
    expect(result.provider).toBe('ppocrv5');
    expect(result.fallbackTriggered).toBe(false);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].modalPerKemasan).toBe(112_000);
    expect(result.items[0].needsReview).toBe(false);
  });

  it('memicu fallback selektif saat PP-OCRv5 timeout / HTTP 500 / confidence rendah, dan menggabungkan hasil hybrid', async () => {
    vi.stubEnv('PPOCR_ENDPOINT_URL', 'https://ppocr.internal.test/ocr');

    // Scenario A: PP-OCRv5 timeout -> falls back to Gemini/Groq free tier
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('The operation timed out', 'TimeoutError'));
    const ppTimeoutRes = await recognizeReceiptWithPpocrV5({
      mimeType: 'image/webp',
      imageBase64: SAMPLE_BASE64,
    });
    expect(ppTimeoutRes.ok).toBe(false);
    expect(ppTimeoutRes.fallbackTriggerReason).toBe('TIMEOUT');

    vi.restoreAllMocks();
    vi.stubEnv('PPOCR_ENDPOINT_URL', 'https://ppocr.internal.test/ocr');

    // Scenario B: PP-OCRv5 low confidence (0.48) with 1 blurry item + 1 clear item -> hybrid merge
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lines: [
            { text: 'Agen Sumber Baru', confidence: 0.52 },
            { text: 'Indomie Goreng 2 dsn @112.000 = 224.000', confidence: 0.88 },
            { text: 'Chitato Keju 1 rcg @18.000 = 99.000', confidence: 0.35 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const fallbackMock = vi.fn().mockResolvedValueOnce({
      provider: 'gemini' as const,
      modelUsed: 'gemini-3.1-flash-lite',
      supplierName: 'Agen Sumber Baru',
      receiptDate: '2026-12-09',
      grandTotal: 242_000,
      items: [
        {
          rawName: 'Indomie Goreng 2 dsn',
          cleanName: 'Indomie Goreng',
          suggestedCategory: 'Makanan' as const,
          packagingUnit: 'Dus',
          jumlahKemasanDibeli: 2,
          isiPerKemasanPcs: 40,
          isPackSizeExplicit: true,
          modalPerKemasan: 112_000,
          rowSubtotal: 224_000,
          confidence: 'HIGH' as const,
        },
        {
          rawName: 'Chitato Keju 1 rcg',
          cleanName: 'Chitato Keju',
          suggestedCategory: 'Snack' as const,
          packagingUnit: 'Renceng',
          jumlahKemasanDibeli: 1,
          isiPerKemasanPcs: 10,
          isPackSizeExplicit: true,
          modalPerKemasan: 18_000,
          rowSubtotal: 18_000,
          confidence: 'HIGH' as const,
        },
      ],
    });

    const hybrid = await runHybridReceiptOcr(
      { mode: 'image', mimeType: 'image/webp', imageBase64: SAMPLE_BASE64 },
      { analyzeFreeTierVision: fallbackMock },
    );

    expect(fallbackMock).toHaveBeenCalledTimes(1);
    expect(hybrid.extractionSource).toBe('hybrid');
    expect(hybrid.provider).toBe('hybrid');
    expect(hybrid.fallbackTriggered).toBe(true);
    expect(hybrid.fallbackReason).toBe('LOW_CONFIDENCE');
    expect(hybrid.items).toHaveLength(2);
    expect(hybrid.items[1].rowSubtotal).toBe(18_000);
    expect(hybrid.items[1].mathMismatchReason).toBeNull();
  });

  it('tetap aman (graceful degrade) tanpa crash saat kuota fallback habis dan PP-OCRv5 hanya membaca sebagian', async () => {
    vi.stubEnv('PPOCR_ENDPOINT_URL', 'https://ppocr.internal.test/ocr');
    vi.stubEnv('OCRSPACE_API_KEY', '');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lines: [
            { text: 'Warung Maju', confidence: 0.5 },
            { text: 'Teh Pucuk 1 dsn @72.000 = 72.000', confidence: 0.48 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const quotaFailFallback = vi.fn().mockRejectedValueOnce(new Error('429 RESOURCE_EXHAUSTED'));

    const degraded = await runHybridReceiptOcr(
      { mode: 'image', mimeType: 'image/webp', imageBase64: SAMPLE_BASE64 },
      { analyzeFreeTierVision: quotaFailFallback },
    );

    expect(degraded.provider).toBe('ppocrv5');
    expect(degraded.fallbackTriggered).toBe(true);
    expect(degraded.items).toHaveLength(1);
    expect(degraded.items[0].needsReview).toBe(true);
    expect(degraded.parseNotice).toContain('Periksa angka');
  });

  it('mendukung fallback OCR.space free tier saat Gemini/Groq gagal', async () => {
    vi.stubEnv('PPOCR_ENDPOINT_URL', '');
    vi.stubEnv('OCRSPACE_API_KEY', 'test-ocrspace-key');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          OCRExitCode: 1,
          IsErroredOnProcessing: false,
          ParsedResults: [
            {
              ParsedText: 'Toko Sinar\nMie Sedaap 2 dsn @108.000 = 216.000\nTotal 216.000',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const ocrSpaceOnly = await recognizeReceiptWithOcrSpace({
      mimeType: 'image/webp',
      imageBase64: SAMPLE_BASE64,
    });
    expect(ocrSpaceOnly.ok).toBe(true);
    expect(ocrSpaceOnly.draft?.provider).toBe('ocrspace');
    expect(ocrSpaceOnly.draft?.items[0].modalPerKemasan).toBe(108_000);
  });

  it('memvalidasi Zod schema untuk data valid maupun cacat / inkonsisten', () => {
    // Valid hybrid adapter payload
    const validRaw = OcrAdapterResponseSchema.safeParse({
      provider: 'ppocrv5',
      extractionSource: 'ppocrv5',
      averageConfidence: 0.91,
      fallbackTriggered: false,
      items: [
        {
          rawName: 'Aqua 3PCS @5.000',
          cleanName: 'Aqua',
          suggestedCategory: 'Minuman',
          packagingUnit: 'Pcs',
          jumlahKemasanDibeli: 3,
          isiPerKemasanPcs: 1,
          isPackSizeExplicit: true,
          modalPerKemasan: 5_000,
          rowSubtotal: 15_000,
          confidenceScore: 0.92,
          confidence: 'HIGH',
          needsReview: false,
        },
      ],
    });
    expect(validRaw.success).toBe(true);

    // Malformed adapter payload (negative confidenceScore, missing rawName)
    const malformed = OcrAdapterResponseSchema.safeParse({
      provider: 'ppocrv5',
      items: [
        {
          rawName: '',
          confidenceScore: 1.8,
        },
      ],
    });
    expect(malformed.success).toBe(false);

    // Build client draft & verify save contract
    const draft = buildReceiptReviewDraft(
      {
        provider: 'hybrid',
        extractionSource: 'hybrid',
        averageConfidence: 0.85,
        fallbackTriggered: true,
        items: [
          {
            rawName: 'Chitato 2 x 12.500 = 25.000',
            cleanName: 'Chitato',
            packagingUnit: 'Pack',
            jumlahKemasanDibeli: 2,
            isiPerKemasanPcs: 10,
            isPackSizeExplicit: true,
            modalPerKemasan: 12_500,
            rowSubtotal: 25_000,
            confidenceScore: 0.88,
            confidence: 'HIGH',
          },
        ],
      },
      [],
    );
    expect(ParsedReceiptDraftClientSchema.safeParse(draft).success).toBe(true);

    // Missing sourceMoney fails save contract
    expect(
      ReceiptSavePayloadContractSchema.safeParse({
        sourceMoney: draft.sourceMoney,
        receiptDateKey: draft.receiptDateKey,
        items: draft.items,
      }).success,
    ).toBe(false);

    // Confirm mergeHybridCandidates helper preserves clean supplier/total
    const merged = mergeHybridCandidates(
      parseOcrLinesToDraft([{ rawText: 'Teh Pucuk 1 dsn @72.000 = 99.000', confidence: 0.5 }]),
      parseOcrLinesToDraft([{ rawText: 'Teh Pucuk 1 dsn @72.000 = 72.000', confidence: 0.92 }]),
      'ROW_MATH_MISMATCH',
    );
    expect(merged.extractionSource).toBe('hybrid');
    expect(merged.items[0].rowSubtotal).toBe(72_000);
    expect(merged.items[0].needsReview).toBe(false);
  });
});
