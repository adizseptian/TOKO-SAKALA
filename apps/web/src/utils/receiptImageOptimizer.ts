export type ReceiptRotationDeg = 0 | 90 | 180 | 270;

export interface ReceiptImageDraft {
  id: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  rotationDeg: ReceiptRotationDeg;
  grayscale: boolean;
  originalBytes: number;
  compressedBytes: number;
  base64Data: string;
  blob: Blob | null;
  sourceBlob?: Blob | null;
  previewObjectUrl: string | null;
}

export interface OptimizeReceiptOptions {
  maxWidth?: number;
  quality?: number;
  contrast?: number;
  grayscale?: boolean;
  rotationDeg?: ReceiptRotationDeg;
}

const DEFAULT_MAX_WIDTH = 1200;
const DEFAULT_WEBP_QUALITY = 0.72;
const DEFAULT_CONTRAST = 1.38;
export const MAX_RECEIPT_IMAGE_BYTES = 1_100_000;

const activeObjectUrls = new Set<string>();

function createSafeUrlApi(): Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> | null {
  if (typeof URL === 'undefined') return null;
  if (typeof URL.createObjectURL !== 'function' || typeof URL.revokeObjectURL !== 'function') {
    return null;
  }
  return URL;
}

export function registerEphemeralObjectUrl(blob: Blob): string | null {
  const urlApi = createSafeUrlApi();
  if (!urlApi) return null;
  const objectUrl = urlApi.createObjectURL(blob);
  activeObjectUrls.add(objectUrl);
  return objectUrl;
}

export function getActiveReceiptObjectUrlCount(): number {
  return activeObjectUrls.size;
}

/**
 * Policy Option A — Process & Discard (0 MB Media Permanen):
 * Revokes all active ephemeral Object URLs and wipes binary buffers/base64/sourceBlob from memory.
 */
export function cleanupReceiptDraft(
  draft?: Partial<ReceiptImageDraft> | null,
  revokeFn: (url: string) => void = (url) => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  },
): void {
  if (draft?.previewObjectUrl) {
    try {
      revokeFn(draft.previewObjectUrl);
    } catch {
      // Ignore already-revoked URL errors during cleanup
    }
    activeObjectUrls.delete(draft.previewObjectUrl);
    draft.previewObjectUrl = null;
  }

  for (const url of Array.from(activeObjectUrls)) {
    try {
      revokeFn(url);
    } catch {
      // Ignore already-revoked URL errors during cleanup
    }
    activeObjectUrls.delete(url);
  }

  if (draft) {
    draft.base64Data = '';
    draft.blob = null;
    draft.sourceBlob = null;
    draft.compressedBytes = 0;
  }
}

export function computeProportionalDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = DEFAULT_MAX_WIDTH,
  rotationDeg: ReceiptRotationDeg = 0,
): { width: number; height: number } {
  const rawW = Math.max(1, Math.round(sourceWidth));
  const rawH = Math.max(1, Math.round(sourceHeight));
  const orientedW = rotationDeg === 90 || rotationDeg === 270 ? rawH : rawW;
  const orientedH = rotationDeg === 90 || rotationDeg === 270 ? rawW : rawH;
  if (orientedW <= maxWidth) return { width: orientedW, height: orientedH };
  const ratio = maxWidth / orientedW;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(orientedH * ratio)),
  };
}

/**
 * High-contrast grayscale transform for thermal & dot-matrix receipts
 * (brightens paper background while keeping faint ink crisp).
 */
export function applyHighContrastGrayscale(
  data: Uint8ClampedArray,
  contrastFactor = DEFAULT_CONTRAST,
): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const adjusted = (luma - 128) * contrastFactor + 128;
    const clamped = adjusted < 0 ? 0 : adjusted > 255 ? 255 : Math.round(adjusted);
    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('RECEIPT_IMAGE_READ_FAILED'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('RECEIPT_IMAGE_DECODE_FAILED'));
    img.src = objectUrl;
  });
}

/**
 * Resizes proportionally to max width 1200px, applies optional 90-deg rotation and
 * high-contrast grayscale (or keeps natural color for colored NCR receipts),
 * and encodes as temporary WebP (quality 0.72) in memory only.
 */
export async function optimizeReceiptImageFile(
  file: File | Blob,
  options: OptimizeReceiptOptions = {},
): Promise<ReceiptImageDraft> {
  if (!file || (file.type && !file.type.startsWith('image/'))) {
    throw new Error('UNSUPPORTED_RECEIPT_FILE');
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const quality = options.quality ?? DEFAULT_WEBP_QUALITY;
  const contrast = options.contrast ?? DEFAULT_CONTRAST;
  const grayscale = options.grayscale ?? true;
  const rotationDeg: ReceiptRotationDeg = options.rotationDeg ?? 0;

  const sourceUrl = registerEphemeralObjectUrl(file);
  if (!sourceUrl) {
    throw new Error('BROWSER_URL_API_UNAVAILABLE');
  }

  try {
    const img = await loadImageElement(sourceUrl);
    const naturalW = Math.max(1, img.naturalWidth || img.width);
    const naturalH = Math.max(1, img.naturalHeight || img.height);
    const { width, height } = computeProportionalDimensions(
      naturalW,
      naturalH,
      maxWidth,
      rotationDeg,
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    if (rotationDeg !== 0) {
      ctx.rotate((rotationDeg * Math.PI) / 180);
    }
    const drawW = rotationDeg === 90 || rotationDeg === 270 ? height : width;
    const drawH = rotationDeg === 90 || rotationDeg === 270 ? width : height;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (grayscale) {
      const imageData = ctx.getImageData(0, 0, width, height);
      applyHighContrastGrayscale(imageData.data, contrast);
      ctx.putImageData(imageData, 0, 0);
    }

    let encodedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', quality),
    );
    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';

    if (!encodedBlob || (encodedBlob.type && encodedBlob.type !== 'image/webp')) {
      encodedBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', Math.max(0.75, quality)),
      );
      mimeType = 'image/jpeg';
    }

    if (!encodedBlob) {
      throw new Error('RECEIPT_IMAGE_ENCODE_FAILED');
    }

    if (encodedBlob.size > MAX_RECEIPT_IMAGE_BYTES) {
      const tighterBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mimeType, 0.56),
      );
      if (tighterBlob && tighterBlob.size <= MAX_RECEIPT_IMAGE_BYTES) {
        encodedBlob = tighterBlob;
      } else if (encodedBlob.size > MAX_RECEIPT_IMAGE_BYTES) {
        throw new Error('RECEIPT_IMAGE_TOO_LARGE');
      }
    }

    const base64Data = await blobToBase64(encodedBlob);
    const previewObjectUrl = registerEphemeralObjectUrl(encodedBlob);

    canvas.width = 0;
    canvas.height = 0;

    return {
      id: `rcpt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      mimeType,
      width,
      height,
      rotationDeg,
      grayscale,
      originalBytes: file.size,
      compressedBytes: encodedBlob.size,
      base64Data,
      blob: encodedBlob,
      sourceBlob: file,
      previewObjectUrl,
    };
  } finally {
    const urlApi = createSafeUrlApi();
    if (urlApi) {
      try {
        urlApi.revokeObjectURL(sourceUrl);
      } catch {
        // ignore
      }
      activeObjectUrls.delete(sourceUrl);
    }
  }
}
