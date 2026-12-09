import { ApiError, scanReceiptViaServer } from '@/api/client';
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

function describeAiFallbackReason(error: unknown): { stageHint: string; statusHint: string } {
  if (error instanceof ApiError) {
    if (error.code === 'GEMINI_API_KEY_NOT_CONFIGURED') {
      return {
        stageHint: 'Kunci AI server (GEMINI_API_KEY) belum disetel — memakai pembaca offline perangkat...',
        statusHint: 'GEMINI_API_KEY belum disetel di server',
      };
    }
    if (error.code === 'GEMINI_API_KEY_INVALID') {
      return {
        stageHint: 'Kunci AI server belum aktif/ditolak — memakai pembaca offline perangkat...',
        statusHint: 'kunci AI server ditolak',
      };
    }
    if (error.code === 'GEMINI_RATE_LIMIT' || error.code === 'RATE_LIMIT_EXCEEDED' || error.status === 429) {
      return {
        stageHint: 'Kuota AI gratis sedang padat — memakai pembaca offline perangkat...',
        statusHint: 'kuota AI sementara penuh',
      };
    }
    if (error.code === 'GEMINI_TIMEOUT' || error.code === 'REQUEST_TIMEOUT' || error.status === 504 || error.status === 408) {
      return {
        stageHint: 'AI melewati batas waktu — memakai pembaca offline perangkat...',
        statusHint: 'respon AI lambat',
      };
    }
    if (error.code === 'OWNER_SESSION_REQUIRED' || error.status === 401) {
      return {
        stageHint: 'Sesi pemilik perlu disegarkan — memakai pembaca offline perangkat...',
        statusHint: 'sesi login perlu disegarkan',
      };
    }
  }
  return {
    stageHint: 'AI sedang tidak terjangkau — memakai pembaca offline perangkat...',
    statusHint: 'koneksi AI sedang tidak terjangkau',
  };
}

export async function processReceiptImageSource(
  file: File | Blob,
  catalog: readonly ReceiptCatalogProduct[],
  onStageChange?: (stageText: string) => void,
  options: OptimizeReceiptOptions = {},
): Promise<ReceiptProcessResult> {
  onStageChange?.('Mengompresi foto nota sementara (WebP)...');
  const imageDraft = await optimizeReceiptImageFile(file, options);

  try {
    onStageChange?.('Membaca item nota dengan AI...');
    let raw: ReceiptOcrRawResponse | null = null;
    let fallbackReason: { stageHint: string; statusHint: string } | null = null;

    try {
      const serverResult = await scanReceiptViaServer({
        mode: 'image',
        mimeType: imageDraft.mimeType,
        imageBase64: imageDraft.base64Data,
      });
      if (serverResult && Array.isArray(serverResult.items) && serverResult.items.length > 0) {
        raw = serverResult;
      } else {
        fallbackReason = {
          stageHint: 'AI tidak menemukan baris barang — memakai pembaca offline perangkat...',
          statusHint: 'AI tidak mendeteksi baris item',
        };
      }
    } catch (error) {
      fallbackReason = describeAiFallbackReason(error);
    }

    if (fallbackReason || !raw) {
      onStageChange?.(fallbackReason?.stageHint ?? 'AI sedang tidak terjangkau — memakai pembaca offline perangkat...');
      if (!imageDraft.blob) {
        throw new Error('RECEIPT_IMAGE_BUFFER_MISSING');
      }
      raw = await recognizeReceiptImageWithTesseract(imageDraft.blob);
    }

    const draft = buildReceiptReviewDraft(raw, catalog);
    const kb = Math.max(1, Math.round(imageDraft.compressedBytes / 1024));
    const statusMessage =
      raw.provider === 'gemini'
        ? `Nota terbaca AI (${kb} KB WebP sementara · ${draft.items.length} baris)`
        : `Dibaca OCR perangkat (${kb} KB WebP sementara · ${draft.items.length} baris${fallbackReason ? ` · ${fallbackReason.statusHint}` : ''}). Periksa hasil sebelum simpan.`;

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
  let raw: ReceiptOcrRawResponse | null = null;

  try {
    const serverResult = await scanReceiptViaServer({
      mode: 'text',
      text: trimmed,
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
