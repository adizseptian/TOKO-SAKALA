import { scanReceiptViaServer } from '@/api/client';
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
    let usedFallback = false;

    try {
      const serverResult = await scanReceiptViaServer({
        mode: 'image',
        mimeType: imageDraft.mimeType,
        imageBase64: imageDraft.base64Data,
      });
      if (serverResult && Array.isArray(serverResult.items) && serverResult.items.length > 0) {
        raw = serverResult;
      } else {
        usedFallback = true;
      }
    } catch {
      usedFallback = true;
    }

    if (usedFallback || !raw) {
      onStageChange?.('AI tidak tersedia — memakai pembaca offline perangkat...');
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
        : `Dibaca OCR perangkat (${kb} KB WebP sementara · ${draft.items.length} baris). Periksa hasil sebelum simpan.`;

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
