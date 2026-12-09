import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { runStoreFinancialEngine } from '@/engine/v1/engineBridge';
import { createDefaultPayload, type TokoSakalaPayload } from '@/storage';
import {
  convertReceiptDocumentToMarkdown,
  detectReceiptDocumentFormat,
} from '@/utils/documentToMarkdown';
import {
  applyHighContrastGrayscale,
  applyUnsharpMask,
  cleanupReceiptDraft,
  computeVerticalTiles,
  exifOrientationToBaseRotation,
  getActiveReceiptObjectUrlCount,
  parseJpegExifOrientation,
  registerEphemeralObjectUrl,
  type ReceiptImageDraft,
} from '@/utils/receiptImageOptimizer';
import {
  applyCascadingDiscounts,
  buildReceiptReviewDraft,
  buildReceiptSavePayload,
  cleanReceiptProductName,
  computeDraftGrandTotalMismatch,
  mapReceiptCategory,
  normalizeReceiptPackaging,
  parseReceiptText,
  recoverOcrDigitsInLine,
  recoverOcrNumericToken,
} from '@/utils/receiptParser';
import {
  analyzeReceiptWithGemini,
  getCandidateGeminiModels,
  getThinkingConfigForModel,
} from '../../../../server/src/receiptOcr';

describe('Consolidated Receipt OCR Engine, Matrix, Wholesale Dictionary & Document Utilities', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('4.1 OCR Character Confusion Matrix', () => {
    it('memulihkan karakter OCR yang sering tertukar pada angka Rupiah & kuantitas', () => {
      expect(recoverOcrNumericToken('112.OOO')).toBe('112.000');
      expect(recoverOcrNumericToken('|85.000')).toBe('85.000');
      expect(recoverOcrNumericToken('2B')).toBe('28');
      expect(recoverOcrNumericToken('1S.500')).toBe('15.500');
      expect(recoverOcrNumericToken('Kp 72.000,00')).toBe('72.000');
      expect(recoverOcrNumericToken('8p 112.000')).toBe('112.000');
      expect(recoverOcrNumericToken('Z5.5OO')).toBe('25.500');
    });

    it('menjaga berat/volume produk (85G, 220ml) serta kata huruf utuh agar tidak rusak', () => {
      const recovered = recoverOcrDigitsInLine('INDM GRG 85G |2B pcs @ 1S.500,00 = 434.OOO');
      expect(recovered).toContain('85G');
      expect(recovered).toContain('28 pcs');
      expect(recovered).toContain('15.500');
      expect(recovered).toContain('434.000');

      const liquidProtected = recoverOcrDigitsInLine('AQUA 220ml |1 dsn @ 38.OOO');
      expect(liquidProtected).toContain('220ml');
      expect(liquidProtected).toContain('1 dsn');
      expect(liquidProtected).toContain('38.000');
    });
  });

  describe('4.2 Notasi Matematika Nota, Diskon Bertingkat, Bonus & Pecahan Kemasan', () => {
    it('mendeteksi angka shorthand ribuan < 500 pada kemasan grosir (tanpa kalikan otomatis)', () => {
      const parsed = parseReceiptText([
        'Grosir Jaya Abadi',
        'INDM GRG 2 dsn @ 112 = 224',
        'Kopi Kapal Api 1 pak @ 4,5',
      ].join('\n'));

      expect(parsed.items).toHaveLength(2);
      expect(parsed.items[0].needsThousandsSuggestion).toBe(true);
      expect(parsed.items[0].shorthandDecimalModal).toBe(112);
      expect(parsed.items[0].modalPerKemasan).toBe(112);

      expect(parsed.items[1].needsThousandsSuggestion).toBe(true);
      expect(parsed.items[1].shorthandDecimalModal).toBe(4.5);
    });

    it('mengekstrak pecahan kemasan 2/6 dus dan 2 dsn + 6 pcs ke extraLoosePcs', () => {
      const parsedSlash = parseReceiptText('Indomie Goreng 2/6 dsn @ 112.000');
      expect(parsedSlash.items[0].jumlahKemasanDibeli).toBe(2);
      expect(parsedSlash.items[0].extraLoosePcs).toBe(6);

      const parsedPlus = parseReceiptText('Teh Pucuk Harum 3 dus + 4 pcs isi 24 @ 72.000');
      expect(parsedPlus.items[0].jumlahKemasanDibeli).toBe(3);
      expect(parsedPlus.items[0].extraLoosePcs).toBe(4);
      expect(parsedPlus.items[0].isiPerKemasanPcs).toBe(24);
    });

    it('memilih modal kemasan yang tepat dari notasi harga ganda @ ecer / dus dan diskon bertingkat', () => {
      const parsedDual = parseReceiptText('INDM GRG 2 dsn @ 2.800 / 112.000 = 224.000');
      expect(parsedDual.items[0].jumlahKemasanDibeli).toBe(2);
      expect(parsedDual.items[0].modalPerKemasan).toBe(112_000);
      expect(parsedDual.items[0].rowSubtotal).toBe(224_000);

      expect(applyCascadingDiscounts(100_000, [5, 2])).toBe(93_100);
      const parsedDisc = parseReceiptText('Nabati Wafer 1 dsn @ 100.000 Disc 5% + 2%');
      expect(parsedDisc.items[0].rowSubtotal).toBe(93_100);
      expect(parsedDisc.items[0].modalPerKemasan).toBe(93_100);
    });

    it('mengekstrak barang bonus (10+1, F.O.C, BNS, Rp 0) dengan modal 0 tanpa menghapus kuantitas', () => {
      const parsed = parseReceiptText([
        'Indomie Goreng 10+1 dsn isi 40 @ 112.000',
        'Teh Pucuk Harum 1 dsn F.O.C',
        'Aqua 600ml 2 pak BNS Rp 0',
      ].join('\n'));

      expect(parsed.items).toHaveLength(4);
      expect(parsed.items[0].jumlahKemasanDibeli).toBe(10);
      expect(parsed.items[0].isFreeBonus).toBeFalsy();
      expect(parsed.items[1].jumlahKemasanDibeli).toBe(1);
      expect(parsed.items[1].isFreeBonus).toBe(true);
      expect(parsed.items[1].modalPerKemasan).toBe(0);

      expect(parsed.items[2].isFreeBonus).toBe(true);
      expect(parsed.items[2].modalPerKemasan).toBe(0);
      expect(parsed.items[3].isFreeBonus).toBe(true);
      expect(parsed.items[3].modalPerKemasan).toBe(0);
    });
  });

  describe('4.3 Kamus Singkatan Grosir & 7 Klasifikasi Kemasan', () => {
    it('menormalisasikan GRS=144, KDI=20, SLP=10, LSN/DZ=12, SAK/ZAK/KRG->Ball, serta eceran', () => {
      expect(normalizeReceiptPackaging('GRS')).toEqual({
        preset: 'Karton',
        unitLabel: 'Karton',
        isiPerKemasanPcs: 144,
        needsPackSizeCheck: false,
      });
      expect(normalizeReceiptPackaging('KDI')).toEqual({
        preset: 'Pack',
        unitLabel: 'Pack',
        isiPerKemasanPcs: 20,
        needsPackSizeCheck: false,
      });
      expect(normalizeReceiptPackaging('SLP')).toEqual({
        preset: 'Pack',
        unitLabel: 'Pack',
        isiPerKemasanPcs: 10,
        needsPackSizeCheck: false,
      });
      expect(normalizeReceiptPackaging('DZ')).toEqual({
        preset: 'Pack',
        unitLabel: 'Pack',
        isiPerKemasanPcs: 12,
        needsPackSizeCheck: false,
      });
      expect(normalizeReceiptPackaging('SAK').preset).toBe('Ball');
      expect(normalizeReceiptPackaging('ZAK').preset).toBe('Ball');
      expect(normalizeReceiptPackaging('KRG').preset).toBe('Ball');
      expect(normalizeReceiptPackaging('KLG')).toMatchObject({ preset: 'Eceran (1 pcs)', isiPerKemasanPcs: 1 });
    });

    it('menguraikan singkatan nama produk grosir dan memetakan tepat ke 6 kategori resmi', () => {
      expect(cleanReceiptProductName('IDM MIE GRG BWG RND')).toContain('Indomie');
      expect(cleanReceiptProductName('SDP MIE AYAM')).toContain('Mie Sedaap');
      expect(cleanReceiptProductName('SKS MIE')).toContain('Mie Suksess');
      expect(cleanReceiptProductName('GLP 1kg')).toContain('Gula Pasir');
      expect(cleanReceiptProductName('MYK GRG RFL')).toContain('Minyak Goreng');

      expect(mapReceiptCategory('IDM GRG')).toBe('Makanan');
      expect(mapReceiptCategory('AMDK 220ml')).toBe('Minuman');
      expect(mapReceiptCategory('Nabati KJU')).toBe('Snack');
      expect(mapReceiptCategory('KPL API')).toBe('Seduhan');
      expect(mapReceiptCategory('GG SURYA 16')).toBe('Rokok');
      expect(mapReceiptCategory('DTR RFL')).toBe('Lainnya');
    });
  });

  describe('4.4 Semua 5 Pola Tata Letak Nota Indonesia', () => {
    it('Pola A: Faktur tabular 1-baris dengan kode SKU/barcode stripped', () => {
      const parsed = parseReceiptText('8998866200011 INDM MIE GRG 2 dsn @ 112.000 = 224.000');
      expect(parsed.items).toHaveLength(1);
      expect(parsed.items[0].cleanName).toBe('Indomie Mie Goreng');
      expect(parsed.items[0].jumlahKemasanDibeli).toBe(2);
      expect(parsed.items[0].modalPerKemasan).toBe(112_000);
    });

    it('Pola B: Struk Thermal 58mm terpotong 2 baris', () => {
      const parsed = parseReceiptText([
        'TOKO BAROKAH THERMAL',
        'INDOMIE SOTO LAMONGAN',
        '2 DUS x 110.000 = 220.000',
        'Total: 220.000',
      ].join('\n'));
      expect(parsed.items).toHaveLength(1);
      expect(parsed.items[0].cleanName).toContain('Indomie Soto Lamongan');
      expect(parsed.items[0].jumlahKemasanDibeli).toBe(2);
      expect(parsed.items[0].modalPerKemasan).toBe(110_000);
      expect(parsed.items[0].rowSubtotal).toBe(220_000);
    });

    it('Pola C: Struk 3-baris dengan baris potongan diskon item di bawahnya', () => {
      const parsed = parseReceiptText([
        'MINIMARKET GROSIR',
        'LE MINERALE 600ML 3 dsn @ 45.000 = 135.000',
        'DISKON ITEM (5.000)',
      ].join('\n'));
      expect(parsed.items).toHaveLength(1);
      expect(parsed.items[0].rowSubtotal).toBe(130_000);
      expect(parsed.items[0].modalPerKemasan).toBe(Math.round(130_000 / 3));
    });

    it('Pola D: Bon kontan tulisan tangan bebas + shorthand ribuan', () => {
      const parsed = parseReceiptText([
        'UD Sumber Makmur',
        'myk grg 3 dsn 180rb',
        'skm 2 klg 24rb',
      ].join('\n'));
      expect(parsed.items).toHaveLength(2);
      expect(parsed.items[0].cleanName).toBe('Minyak Goreng');
      expect(parsed.items[0].jumlahKemasanDibeli).toBe(3);
      expect(parsed.items[0].rowSubtotal).toBe(180_000);
      expect(parsed.items[1].cleanName).toBe('Susu Kental Manis');
    });

    it('Pola E: List pesan WhatsApp agen + Diskon Nota & Ongkir footer', () => {
      const parsed = parseReceiptText([
        'Agen Sembako Maju',
        '- INDM GRG 2 dsn @112rb',
        '* Kopi Kapal Api 3 rcg @12rb',
        'Diskon Nota: 10.000',
        'Ongkir: 15.000',
        'Total: 265.000',
      ].join('\n'));

      expect(parsed.items).toHaveLength(2);
      expect(parsed.discountTotal).toBe(10_000);
      expect(parsed.extraFeeTotal).toBe(15_000);
      expect(parsed.grandTotal).toBe(265_000);

      const draft = buildReceiptReviewDraft(parsed, []);
      expect(computeDraftGrandTotalMismatch(draft.items, draft.grandTotalNota, draft.discountNota, draft.extraFeeNota)).toBe(false);
    });
  });

  describe('2 & 3 Client Pre-processing, Document Extractor, Multi-Model & Atomic Save', () => {
    it('membaca EXIF Orientation JPEG, Vertical Tiling > 2.4x (overlap 15%), serta Contrast Stretch & Sharpening', () => {
      // Bangun JPEG minimal dengan header EXIF Orientation = 6 (90° CW)
      const buf = new ArrayBuffer(64);
      const view = new DataView(buf);
      view.setUint16(0, 0xffd8, false); // SOI
      view.setUint16(2, 0xffe1, false); // APP1
      view.setUint16(4, 38, false); // length
      // "Exif\0\0"
      view.setUint8(6, 0x45);
      view.setUint8(7, 0x78);
      view.setUint8(8, 0x69);
      view.setUint8(9, 0x66);
      view.setUint16(10, 0x0000, false);
      // TIFF Big Endian ("MM"), magic 42, IFD offset 8
      view.setUint16(12, 0x4d4d, false);
      view.setUint16(14, 42, false);
      view.setUint32(16, 8, false);
      // IFD at offset 20: 1 entry -> tag 0x0112 (Orientation), type SHORT, count 1, val 6
      view.setUint16(20, 1, false);
      view.setUint16(22, 0x0112, false);
      view.setUint16(24, 3, false);
      view.setUint32(26, 1, false);
      view.setUint16(30, 6, false);

      expect(parseJpegExifOrientation(buf)).toBe(6);
      expect(exifOrientationToBaseRotation(6)).toEqual({ rotationDeg: 90, flipX: false });

      const normalTiles = computeVerticalTiles(1000, 1800);
      expect(normalTiles).toHaveLength(1);

      const tallTiles = computeVerticalTiles(1000, 3600);
      expect(tallTiles).toHaveLength(2);
      expect(tallTiles[0].height).toBeGreaterThan(1800);
      expect(tallTiles[1].y).toBeLessThan(1800); // overlap 15%

      const superTallTiles = computeVerticalTiles(1000, 4500);
      expect(superTallTiles).toHaveLength(3);

      // Contrast stretch & unsharp mask on pixel buffer
      const pixels = new Uint8ClampedArray(4 * 9); // 3x3 RGBA
      for (let i = 0; i < 9; i += 1) {
        const idx = i * 4;
        const val = 100 + i * 10;
        pixels[idx] = val;
        pixels[idx + 1] = val + 2;
        pixels[idx + 2] = val - 2;
        pixels[idx + 3] = 255;
      }
      applyHighContrastGrayscale(pixels, 1.38);
      expect(pixels[0]).toBe(pixels[1]);
      expect(pixels[1]).toBe(pixels[2]);
      expect(pixels[8 * 4]).toBeGreaterThan(pixels[0]);
      applyUnsharpMask(pixels, 3, 3, 0.4);
      expect(pixels[4 * 4]).toBeGreaterThanOrEqual(0);
      expect(pixels[4 * 4]).toBeLessThanOrEqual(255);
    });

    it('mengekstrak CSV & Excel (.xlsx) 0-token langsung di memori browser', async () => {
      expect(detectReceiptDocumentFormat('nota.xlsx')).toBe('xlsx');
      expect(detectReceiptDocumentFormat('faktur.pdf')).toBe('pdf');
      expect(detectReceiptDocumentFormat('bon.docx')).toBe('docx');

      const csvBlob = new Blob(['Toko Maju\nIndomie Goreng,2 dsn,112.000'], { type: 'text/csv' });
      const csvOut = await convertReceiptDocumentToMarkdown(csvBlob, 'nota.csv');
      expect(csvOut.format).toBe('csv');
      expect(csvOut.text).toContain('Indomie Goreng | 2 dsn | 112.000');

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([
        ['Toko Excel Jaya'],
        ['Aqua 600ml', '1 dsn', '42.000'],
      ]);
      XLSX.utils.book_append_sheet(wb, ws, 'Nota');
      const xlsxBytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
      const xlsxBlob = new Blob([xlsxBytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const xlsxOut = await convertReceiptDocumentToMarkdown(xlsxBlob, 'nota.xlsx');
      expect(xlsxOut.format).toBe('xlsx');
      expect(xlsxOut.text).toContain('Aqua 600ml | 1 dsn | 42.000');
    });

    it('rotasi model dinamis GEMINI_MODEL & fallback Groq Free Tier REST API', async () => {
      vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');
      vi.stubEnv('GEMINI_FALLBACK_MODEL', 'gemini-2.5-flash-lite');
      expect(getCandidateGeminiModels().slice(0, 2)).toEqual([
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
      ]);
      expect(getThinkingConfigForModel('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });

      vi.stubEnv('GEMINI_API_KEY', '');
      vi.stubEnv('GROQ_API_KEY', 'gsk_test_dummy_key');
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    supplierName: 'Grosir Groq',
                    receiptDate: '2026-12-08',
                    grandTotal: 112000,
                    items: [
                      {
                        rawName: 'INDM GRG 1 dsn',
                        cleanName: 'Indomie Goreng',
                        suggestedCategory: 'Makanan',
                        packagingUnit: 'Dus',
                        jumlahKemasanDibeli: 1,
                        isiPerKemasanPcs: 40,
                        isPackSizeExplicit: true,
                        modalPerKemasan: 112000,
                        rowSubtotal: 112000,
                        confidence: 'HIGH',
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const res = await analyzeReceiptWithGemini({
        mode: 'text',
        text: 'INDM GRG 1 dsn 112000',
        catalogNames: ['Indomie Goreng'],
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(res.provider).toBe('groq');
      expect(res.items[0].cleanName).toBe('Indomie Goreng');
    });

    it('menyimpan item berbayar + bonus Rp 0 + pecahan extraLoosePcs dan membersihkan tiles lewat cleanupReceiptDraft', () => {
      const basePayload: TokoSakalaPayload = {
        ...createDefaultPayload(),
        products: [],
      };

      const parsed = parseReceiptText('Indomie Goreng Baru 2+1 dsn isi 40 @ 120.000');
      const draft = buildReceiptReviewDraft(parsed, []);
      draft.sourceMoney = 'SETORAN';
      draft.items[0].hargaJualPerPcs = 3_500;
      draft.items[0].extraLoosePcs = 10; // 2*40 + 10 = 90 pcs paid @ 3000/pcs = 270.000, + 1*40 = 40 pcs bonus @ 0 = total 130 pcs

      const saved = buildReceiptSavePayload({
        draft,
        currentPayload: basePayload,
        catalog: [],
        occurredAtIso: '2026-12-09T02:00:00.000Z',
      });

      expect(saved.newProductsCount).toBe(1);
      expect(saved.totalPiecesAdded).toBe(130);
      expect(saved.totalCost).toBe(270_000);

      const engineCatalog = saved.nextPayload.products.map((p) => ({
        ...p,
        costPerPack: p.costPerPack ?? null,
      }));
      const summary = runStoreFinancialEngine(saved.nextPayload, engineCatalog);
      const newProd = saved.nextPayload.products[0];
      expect(summary.stockByProduct.get(newProd.id)?.availableUnits).toBe(130);
      // Moving average drops when 40 bonus Rp 0 pcs are included alongside paid pcs
      expect(summary.stockByProduct.get(newProd.id)?.latestUnitCost).toBeLessThan(3_000);

      const urlMock = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost:3000/tile-wipe');
      const revokeMock = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const previewUrl = registerEphemeralObjectUrl(new Blob(['img'], { type: 'image/webp' }));
      expect(urlMock).toHaveBeenCalled();

      const imgDraft: ReceiptImageDraft = {
        id: 'wipe-test',
        mimeType: 'image/webp',
        width: 1000,
        height: 3600,
        rotationDeg: 0,
        grayscale: true,
        originalBytes: 50_000,
        compressedBytes: 24_000,
        base64Data: 'AAAA',
        blob: new Blob(['a']),
        sourceBlob: new Blob(['b']),
        previewObjectUrl: previewUrl,
        tiles: [
          {
            index: 0,
            width: 1000,
            height: 2000,
            mimeType: 'image/webp',
            compressedBytes: 12_000,
            base64Data: 'TILE1',
            blob: new Blob(['t1']),
          },
        ],
      };

      cleanupReceiptDraft(imgDraft);
      expect(revokeMock).toHaveBeenCalledWith('blob:http://localhost:3000/tile-wipe');
      expect(imgDraft.tiles).toEqual([]);
      expect(imgDraft.base64Data).toBe('');
      expect(imgDraft.blob).toBeNull();
      expect(imgDraft.sourceBlob).toBeNull();
      expect(getActiveReceiptObjectUrlCount()).toBe(0);
    });
  });
});
