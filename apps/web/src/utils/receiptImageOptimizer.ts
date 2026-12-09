export type ReceiptRotationDeg = 0 | 90 | 180 | 270;

export interface ReceiptImageTile {
  index: number;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
  compressedBytes: number;
  base64Data: string;
  blob: Blob | null;
}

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
  tiles?: ReceiptImageTile[];
}

export interface OptimizeReceiptOptions {
  maxWidth?: number;
  quality?: number;
  contrast?: number;
  grayscale?: boolean;
  sharpen?: boolean;
  rotationDeg?: ReceiptRotationDeg;
}

const DEFAULT_MAX_WIDTH = 1200;
const DEFAULT_WEBP_QUALITY = 0.72;
const DEFAULT_CONTRAST = 1.38;
const VERTICAL_TILING_ASPECT_THRESHOLD = 2.4;
const VERTICAL_TILING_OVERLAP_RATIO = 0.15;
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
 * Revokes all active ephemeral Object URLs and wipes binary buffers/base64/tiles/sourceBlob from memory.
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
    if (Array.isArray(draft.tiles)) {
      for (const tile of draft.tiles) {
        tile.base64Data = '';
        tile.blob = null;
        tile.compressedBytes = 0;
      }
      draft.tiles = [];
    }
    draft.base64Data = '';
    draft.blob = null;
    draft.sourceBlob = null;
    draft.compressedBytes = 0;
  }
}

/**
 * Reads JPEG EXIF Orientation tag (0x0112) in the first 64 KB without external dependencies.
 * Returns 1 when orientation metadata is absent or file is not JPEG.
 */
export function parseJpegExifOrientation(buffer: ArrayBuffer): number {
  if (buffer.byteLength < 12) return 1;
  const view = new DataView(buffer);
  if (view.getUint16(0, false) !== 0xffd8) return 1;

  let offset = 2;
  const maxScan = Math.min(view.byteLength, 65_536);

  while (offset + 4 <= maxScan) {
    const marker = view.getUint16(offset, false);
    offset += 2;
    if ((marker & 0xff00) !== 0xff00) break;
    if (marker === 0xffda || marker === 0xffd9) break;

    const length = view.getUint16(offset, false);
    if (length < 2 || offset + length > view.byteLength) break;

    if (marker === 0xffe1 && offset + 10 <= view.byteLength) {
      // Check "Exif\0\0"
      if (
        view.getUint8(offset + 2) === 0x45 &&
        view.getUint8(offset + 3) === 0x78 &&
        view.getUint8(offset + 4) === 0x69 &&
        view.getUint8(offset + 5) === 0x66 &&
        view.getUint8(offset + 6) === 0x00 &&
        view.getUint8(offset + 7) === 0x00
      ) {
        const tiffStart = offset + 8;
        if (tiffStart + 8 > view.byteLength) return 1;
        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifdStart = tiffStart + firstIfdOffset;
        if (ifdStart + 2 > view.byteLength) return 1;

        const entries = view.getUint16(ifdStart, littleEndian);
        for (let i = 0; i < entries; i += 1) {
          const entryOffset = ifdStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          const tag = view.getUint16(entryOffset, littleEndian);
          if (tag === 0x0112) {
            const val = view.getUint16(entryOffset + 8, littleEndian);
            return val >= 1 && val <= 8 ? val : 1;
          }
        }
        return 1;
      }
    }

    offset += length;
  }

  return 1;
}

export function exifOrientationToBaseRotation(orientation: number): {
  rotationDeg: ReceiptRotationDeg;
  flipX: boolean;
} {
  switch (orientation) {
    case 2:
      return { rotationDeg: 0, flipX: true };
    case 3:
      return { rotationDeg: 180, flipX: false };
    case 4:
      return { rotationDeg: 180, flipX: true };
    case 5:
      return { rotationDeg: 90, flipX: true };
    case 6:
      return { rotationDeg: 90, flipX: false };
    case 7:
      return { rotationDeg: 270, flipX: true };
    case 8:
      return { rotationDeg: 270, flipX: false };
    default:
      return { rotationDeg: 0, flipX: false };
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
 * Splits very tall receipts (height/width > 2.4) into 2-3 vertical tiles
 * with 15% overlap so thermal rows stay readable without downscaling detail.
 */
export function computeVerticalTiles(
  totalWidth: number,
  totalHeight: number,
  overlapRatio = VERTICAL_TILING_OVERLAP_RATIO,
): Array<{ y: number; height: number }> {
  const w = Math.max(1, Math.round(totalWidth));
  const h = Math.max(1, Math.round(totalHeight));
  const aspect = h / w;
  if (aspect <= VERTICAL_TILING_ASPECT_THRESHOLD) {
    return [{ y: 0, height: h }];
  }

  const sliceCount = aspect > 4.0 ? 3 : 2;
  const rawStep = h / sliceCount;
  const overlapPx = Math.round(rawStep * overlapRatio);
  const tiles: Array<{ y: number; height: number }> = [];

  for (let idx = 0; idx < sliceCount; idx += 1) {
    const startY = idx === 0 ? 0 : Math.max(0, Math.round(idx * rawStep - overlapPx));
    const endY = idx === sliceCount - 1 ? h : Math.min(h, Math.round((idx + 1) * rawStep + overlapPx));
    tiles.push({
      y: startY,
      height: Math.max(1, endY - startY),
    });
  }

  return tiles;
}

/**
 * High-contrast grayscale transform + Luminance Contrast Stretch (2%-98% percentile)
 * for faint thermal, dot-matrix NCR, and handwritten receipts.
 */
export function applyHighContrastGrayscale(
  data: Uint8ClampedArray,
  contrastFactor = DEFAULT_CONTRAST,
): void {
  const pixelCount = data.length / 4;
  if (pixelCount <= 0) return;

  const hist = new Uint32Array(256);
  const lumaBuf = new Float32Array(pixelCount);

  for (let p = 0; p < pixelCount; p += 1) {
    const idx = p * 4;
    const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    lumaBuf[p] = luma;
    const bin = luma < 0 ? 0 : luma > 255 ? 255 : Math.round(luma);
    hist[bin] += 1;
  }

  // Locate 2% black-point & 98% white-point for histogram stretch when image has tonal range
  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.ceil(pixelCount * 0.98);
  let cumulative = 0;
  let minBin = 0;
  let maxBin = 255;
  let foundLow = false;

  for (let b = 0; b < 256; b += 1) {
    cumulative += hist[b];
    if (!foundLow && cumulative >= lowTarget) {
      minBin = b;
      foundLow = true;
    }
    if (cumulative >= highTarget) {
      maxBin = b;
      break;
    }
  }

  const span = maxBin - minBin;
  const useStretch = span >= 28 && span < 235;

  for (let p = 0; p < pixelCount; p += 1) {
    let luma = lumaBuf[p];
    if (useStretch) {
      luma = ((luma - minBin) * 255) / span;
    }
    const adjusted = (luma - 128) * contrastFactor + 128;
    const clamped = adjusted < 0 ? 0 : adjusted > 255 ? 255 : Math.round(adjusted);
    const idx = p * 4;
    data[idx] = clamped;
    data[idx + 1] = clamped;
    data[idx + 2] = clamped;
  }
}

/**
 * Lightweight 3x3 unsharp mask sharpening for crisp receipt digits.
 */
export function applyUnsharpMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.42,
): void {
  if (width < 3 || height < 3 || amount <= 0) return;
  const copy = new Uint8ClampedArray(data);
  const rowStride = width * 4;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * rowStride + x * 4;
      const center = copy[idx];
      const neighbors =
        (copy[idx - 4] +
          copy[idx + 4] +
          copy[idx - rowStride] +
          copy[idx + rowStride] +
          copy[idx - rowStride - 4] +
          copy[idx - rowStride + 4] +
          copy[idx + rowStride - 4] +
          copy[idx + rowStride + 4]) /
        8;
      const sharpened = Math.round(center + amount * (center - neighbors));
      const clamped = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
      data[idx] = clamped;
      data[idx + 1] = clamped;
      data[idx + 2] = clamped;
    }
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

async function encodeCanvasToReceiptBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> {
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

  return { blob: encodedBlob, mimeType };
}

/**
 * Resizes proportionally to max width 1200px, auto-corrects EXIF + user rotation,
 * applies luminance contrast stretch + unsharp mask sharpening in grayscale mode,
 * produces 15% overlapping Vertical Tiles when aspect > 2.4, and encodes WebP in RAM only.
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
  const sharpen = options.sharpen ?? true;
  const extraRotation: ReceiptRotationDeg = options.rotationDeg ?? 0;

  let exifOrientation = 1;
  try {
    const headSlice = file.slice(0, 65_536);
    const headBuf = typeof headSlice.arrayBuffer === 'function'
      ? await headSlice.arrayBuffer()
      : await new Response(headSlice).arrayBuffer();
    exifOrientation = parseJpegExifOrientation(headBuf);
  } catch {
    exifOrientation = 1;
  }

  const exifBase = exifOrientationToBaseRotation(exifOrientation);
  const effectiveRotation = (((exifBase.rotationDeg + extraRotation) % 360) as ReceiptRotationDeg);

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
      effectiveRotation,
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
    if (effectiveRotation !== 0) {
      ctx.rotate((effectiveRotation * Math.PI) / 180);
    }
    if (exifBase.flipX) {
      ctx.scale(-1, 1);
    }
    const drawW = effectiveRotation === 90 || effectiveRotation === 270 ? height : width;
    const drawH = effectiveRotation === 90 || effectiveRotation === 270 ? width : height;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (grayscale) {
      const imageData = ctx.getImageData(0, 0, width, height);
      applyHighContrastGrayscale(imageData.data, contrast);
      if (sharpen) {
        applyUnsharpMask(imageData.data, width, height, 0.4);
      }
      ctx.putImageData(imageData, 0, 0);
    }

    const { blob: encodedBlob, mimeType } = await encodeCanvasToReceiptBlob(canvas, quality);
    const base64Data = await blobToBase64(encodedBlob);
    const previewObjectUrl = registerEphemeralObjectUrl(encodedBlob);

    // Vertical Tiling (15% overlap) for long receipts (aspect ratio > 2.4)
    const tileSpecs = computeVerticalTiles(width, height, VERTICAL_TILING_OVERLAP_RATIO);
    let tiles: ReceiptImageTile[] | undefined;
    if (tileSpecs.length > 1) {
      tiles = [];
      for (let i = 0; i < tileSpecs.length; i += 1) {
        const spec = tileSpecs[i];
        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = width;
        tileCanvas.height = spec.height;
        const tCtx = tileCanvas.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(canvas, 0, spec.y, width, spec.height, 0, 0, width, spec.height);
          const encodedTile = await encodeCanvasToReceiptBlob(tileCanvas, quality);
          const tileB64 = await blobToBase64(encodedTile.blob);
          tiles.push({
            index: i,
            width,
            height: spec.height,
            mimeType: encodedTile.mimeType,
            compressedBytes: encodedTile.blob.size,
            base64Data: tileB64,
            blob: encodedTile.blob,
          });
        }
        tileCanvas.width = 0;
        tileCanvas.height = 0;
      }
    }

    canvas.width = 0;
    canvas.height = 0;

    return {
      id: `rcpt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      mimeType,
      width,
      height,
      rotationDeg: extraRotation,
      grayscale,
      originalBytes: file.size,
      compressedBytes: encodedBlob.size,
      base64Data,
      blob: encodedBlob,
      sourceBlob: file,
      previewObjectUrl,
      ...(tiles ? { tiles } : {}),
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
