import { ApiError, scanReceiptViaServer } from '@/api/client';
import { convertReceiptDocumentToMarkdown } from './documentToMarkdown';
import {
  cleanupReceiptDraft,
  optimizeReceiptImageFile,
  type OptimizeReceiptOptions,
  type ReceiptImageDraft,
} from './receiptImageOptimizer';
import {
  buildReceiptReviewDraft,
  parseReceiptText,
  recognizeReceiptImageWithTesseract,
  type ReceiptCatalogProduct,
  type ReceiptOcrRawResponse,
  type ReceiptReviewDraft,
} from './receiptParser';

export interface ReceiptProcessResult {
  draft: ReceiptReviewDraft;
  raw: ReceiptOcrRawResponse;
  imageDraft: ReceiptImageDraft | null;
  statusMessage: string;
}

function getCatalogContextNames(catalog: readonly ReceiptCatalogProduct[]): string[] {
  return catalog
    .filter((p) => p.active !== false)
    .map((p) => p.name.trim())
    .filter(Boolean)
    .slice(0, 200);
}

function describeAiFallbackReason(error: unknown): { stageHint: string; statusHint: string } {
  if (error instanceof ApiError) {
    if (error.code === 'GEMINI_API_KEY_NOT_CONFIGURED') {
      return {
        stageHint: 'Meninjau ulang dengan pembaca offline perangkat...',
        statusHint: 'memakai pembaca perangkat',
      };
    }
    if (error.code === 'GEMINI_API_KEY_INVALID') {
      return {
        stageHint: 'Meninjau ulang bagian buram di perangkat...',
        statusHint: 'kunci cadangan tidak aktif',
      };
    }
    if (error.code === 'GEMINI_RATE_LIMIT' || error.code === 'RATE_LIMIT_EXCEEDED' || error.status === 429) {
      return {
        stageHint: 'Layanan cadangan sedang padat — membaca di perangkat...',
        statusHint: 'kuota cadangan sementara penuh',
      };
    }
    if (error.code === 'GEMINI_TIMEOUT' || error.code === 'REQUEST_TIMEOUT' || error.status === 504 || error.status === 408) {
      return {
        stageHint: 'Respon melambat — melanjutkan pembacaan di perangkat...',
        statusHint: 'respon lambat',
      };
    }
    if (error.code === 'OWNER_SESSION_REQUIRED' || error.status === 401) {
      return {
        stageHint: 'Sesi perlu disegarkan — melanjutkan pembacaan lokal...',
        statusHint: 'sesi login perlu disegarkan',
      };
    }
  }
  return {
    stageHint: 'Gagal terbaca via server — mencoba pembaca perangkat atau isi manual...',
    statusHint: 'koneksi server terganggu',
  };
}

function getProviderDisplayLabel(provider?: ReceiptOcrRawResponse['provider']): string {
  switch (provider) {
    case 'ppocrv5':
      return 'PP-OCRv5';
    case 'hybrid':
      return 'Hybrid OCR';
    case 'ocrspace':
      return 'OCR.space';
    case 'gemini':
      return 'AI Gemini';
    case 'groq':
      return 'Groq AI';
    default:
      return 'OCR perangkat';
  }
}

export async function processReceiptImageSource(
  file: File | Blob,
  catalog: readonly ReceiptCatalogProduct[],
  onStageChange?: (stageText: string) => void,
  options: OptimizeReceiptOptions = {},
): Promise<ReceiptProcessResult> {
  onStageChange?.('Merapikan foto nota (WebP)...');
  const imageDraft = await optimizeReceiptImageFile(file, options);
  const catalogNames = getCatalogContextNames(catalog);
  const tileCount = imageDraft.tiles?.length ?? 1;

  try {
    onStageChange?.(
      tileCount > 1
        ? `Membaca ${tileCount} potongan struk...`
        : 'Membaca struk...',
    );
    let raw: ReceiptOcrRawResponse | null = null;
    let fallbackReason: { stageHint: string; statusHint: string } | null = null;

    try {
      const serverResult = await scanReceiptViaServer({
        mode: 'image',
        mimeType: imageDraft.mimeType,
        imageBase64: imageDraft.base64Data,
        ...(tileCount > 1 && imageDraft.tiles
          ? {
              tiles: imageDraft.tiles.map((t) => ({
                mimeType: t.mimeType,
                imageBase64: t.base64Data,
              })),
            }
          : {}),
        ...(catalogNames.length > 0 ? { catalogNames } : {}),
      });
      if (serverResult?.fallbackTriggered) {
        onStageChange?.('Meninjau ulang bagian buram...');
      }
      if (serverResult && Array.isArray(serverResult.items) && serverResult.items.length > 0) {
        raw = serverResult;
      } else if (serverResult?.rawText && serverResult.rawText.trim().length >= 3) {
        const rescued = parseReceiptText(serverResult.rawText);
        if (rescued.items.length > 0) {
          raw = {
            ...rescued,
            provider: serverResult.provider ?? 'ppocrv5',
            extractionSource: serverResult.extractionSource ?? 'ppocrv5',
            averageConfidence: serverResult.averageConfidence,
            fallbackTriggered: serverResult.fallbackTriggered,
            fallbackReason: serverResult.fallbackReason,
            parseNotice:
              serverResult.parseNotice ??
              'Sebagian baris perlu diperiksa manual sebelum disimpan.',
          };
        } else {
          fallbackReason = {
            stageHint: 'Meninjau ulang bagian buram di perangkat...',
            statusHint: 'baris barang belum lengkap',
          };
        }
      } else {
        fallbackReason = {
          stageHint: 'Struk belum jelas — mencoba pembaca perangkat...',
          statusHint: 'baris barang belum terbaca',
        };
      }
    } catch (error) {
      fallbackReason = describeAiFallbackReason(error);
    }

    if (fallbackReason || !raw) {
      onStageChange?.(fallbackReason?.stageHint ?? 'Meninjau ulang di perangkat...');
      if (!imageDraft.blob) {
        throw new Error('RECEIPT_IMAGE_BUFFER_MISSING');
      }
      raw = await recognizeReceiptImageWithTesseract(imageDraft.blob);
    }

    const draft = buildReceiptReviewDraft(raw, catalog);
    const kb = Math.max(1, Math.round(imageDraft.compressedBytes / 1024));
    const tileBadge = tileCount > 1 ? ` · ${tileCount} bagian` : '';
    const providerLabel = getProviderDisplayLabel(raw.provider);
    const reviewCount = draft.items.filter((item) => item.needsReview).length;

    const statusMessage =
      draft.items.length === 0
        ? 'Gagal terbaca — coba foto lebih terang atau isi manual.'
        : reviewCount > 0
          ? `Siap diperiksa (${providerLabel} · ${draft.items.length} baris, ${reviewCount} perlu cek · ${kb} KB${tileBadge})`
          : `Siap diperiksa (${providerLabel} · ${draft.items.length} baris · ${kb} KB${tileBadge})`;

    return { draft, raw, imageDraft, statusMessage };
  } catch (error) {
    cleanupReceiptDraft(imageDraft);
    throw error;
  }
}

export async function processReceiptTextSource(
  rawText: string,
  catalog: readonly ReceiptCatalogProduct[],
  onStageChange?: (stageText: string) => void,
): Promise<ReceiptProcessResult> {
  const trimmed = rawText.trim();
  if (trimmed.length < 3) {
    throw new Error('Tempel teks nota atau rincian belanja terlebih dahulu.');
  }

  onStageChange?.('Memetakan baris teks nota...');
  const catalogNames = getCatalogContextNames(catalog);
  let raw: ReceiptOcrRawResponse | null = null;

  try {
    const serverResult = await scanReceiptViaServer({
      mode: 'text',
      text: trimmed,
      ...(catalogNames.length > 0 ? { catalogNames } : {}),
    });
    if (serverResult && Array.isArray(serverResult.items) && serverResult.items.length > 0) {
      raw = serverResult;
    }
  } catch {
    // Seamless offline / missing-key fallback to local deterministic WhatsApp/receipt parser
  }

  if (!raw || raw.items.length === 0) {
    raw = parseReceiptText(trimmed);
  }

  const draft = buildReceiptReviewDraft(raw, catalog);
  const statusMessage =
    draft.items.length > 0
      ? `${draft.items.length} item berhasil dipetakan dari teks nota.`
      : 'Baris barang belum terdeteksi otomatis. Tambah manual di bawah.';

  return {
    draft,
    raw,
    imageDraft: null,
    statusMessage,
  };
}

/**
 * 0-Token Client Document Flow: Extracts Excel/CSV/PDF/Word in browser RAM
 * then parses locally with deterministic layout archetypes.
 */
export async function processReceiptDocumentSource(
  file: File | Blob,
  catalog: readonly ReceiptCatalogProduct[],
  onStageChange?: (stageText: string) => void,
): Promise<ReceiptProcessResult> {
  onStageChange?.('Mengekstrak teks dokumen di perangkat...');
  const extracted = await convertReceiptDocumentToMarkdown(file);

  onStageChange?.(`Memetakan baris dari file ${extracted.format.toUpperCase()}...`);
  const parsed = parseReceiptText(extracted.text);
  const draft = buildReceiptReviewDraft(parsed, catalog);
  const formatLabel = extracted.format.toUpperCase();
  const statusMessage =
    draft.items.length > 0
      ? `File ${formatLabel} (${extracted.pageOrSheetCount} bagian) dipetakan lokal: ${draft.items.length} item siap dicek.`
      : `File ${formatLabel} terbaca, silakan lengkapi atau tambah baris barang manual.`;

  return {
    draft,
    raw: parsed,
    imageDraft: null,
    statusMessage,
  };
}
