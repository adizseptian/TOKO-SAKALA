import { z } from "zod";
import {
  OcrBoundingBoxSchema,
  OcrRawLineSchema,
  type OcrRawLine,
} from "./receiptLineParser.js";

const DEFAULT_PPOCR_TIMEOUT_MS = 12_000;
const DEFAULT_PPOCR_CONFIDENCE_THRESHOLD = 0.65;
const MAX_PPOCR_DECODED_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(["image/webp", "image/jpeg", "image/png"]);

export type PpocrFallbackReason =
  | "ENDPOINT_NOT_CONFIGURED"
  | "INVALID_ENDPOINT_URL"
  | "INVALID_IMAGE_INPUT"
  | "TIMEOUT"
  | "HTTP_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "EMPTY_TEXT"
  | "LOW_CONFIDENCE"
  | "NO_NOMINAL_DETECTED";

export interface PpocrTileInput {
  mimeType: string;
  imageBase64: string;
}

export interface PpocrNormalizedResult {
  ok: boolean;
  lines: OcrRawLine[];
  joinedText: string;
  averageConfidence: number;
  lineCount: number;
  hasNumericNominal: boolean;
  isDegraded: boolean;
  fallbackTriggerReason?: PpocrFallbackReason;
  errorMessage?: string;
}

const PpocrRawLineFlexibleSchema = z.object({
  text: z.string().optional(),
  rawText: z.string().optional(),
  rec_text: z.string().optional(),
  confidence: z.number().optional(),
  score: z.number().optional(),
  rec_score: z.number().optional(),
  box: z.unknown().optional(),
  boundingBox: OcrBoundingBoxSchema.nullable().optional(),
  bbox: z.array(z.number()).optional(),
});

const PpocrEndpointResponseSchema = z.object({
  lines: z.array(PpocrRawLineFlexibleSchema).optional(),
  results: z.array(z.unknown()).optional(),
  result: z.array(z.unknown()).optional(),
  dt_boxes: z.array(z.unknown()).optional(),
  rec_res: z.array(z.unknown()).optional(),
  rawText: z.string().optional(),
  text: z.string().optional(),
  averageConfidence: z.number().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export function getPpocrConfig(): {
  endpointUrl: string | null;
  apiToken: string | null;
  timeoutMs: number;
  confidenceThreshold: number;
} {
  const endpointUrl = process.env.PPOCR_ENDPOINT_URL?.trim() || null;
  const apiToken = process.env.PPOCR_API_TOKEN?.trim() || null;
  const rawTimeout = Number(process.env.PPOCR_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 2_000 && rawTimeout <= 30_000
      ? Math.round(rawTimeout)
      : DEFAULT_PPOCR_TIMEOUT_MS;
  const rawThreshold = Number(process.env.PPOCR_CONFIDENCE_THRESHOLD);
  const confidenceThreshold =
    Number.isFinite(rawThreshold) && rawThreshold > 0 && rawThreshold <= 1
      ? rawThreshold
      : DEFAULT_PPOCR_CONFIDENCE_THRESHOLD;

  return { endpointUrl, apiToken, timeoutMs, confidenceThreshold };
}

export function validatePpocrEndpointUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    // Block cloud instance metadata endpoints even if misconfigured in env
    if (
      host === "169.254.169.254" ||
      host === "metadata.google.internal" ||
      host === "metadata"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function estimateBase64DecodedBytes(base64: string): number {
  const stripped = base64.replace(/\s+/g, "");
  const padding = stripped.endsWith("==") ? 2 : stripped.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((stripped.length * 3) / 4) - padding);
}

function clampConfidence(val: unknown, fallback = 0.8): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  if (num > 1 && num <= 100) return Number((num / 100).toFixed(3));
  return Math.min(1, Math.max(0, Number(num.toFixed(3))));
}

function extractBoundingBox(rawBox: unknown, yOffset = 0): z.infer<typeof OcrBoundingBoxSchema> | null {
  // Handle { x, y, width, height }
  if (rawBox && typeof rawBox === "object" && !Array.isArray(rawBox)) {
    const candidate = OcrBoundingBoxSchema.safeParse(rawBox);
    if (candidate.success) {
      return { ...candidate.data, y: candidate.data.y + yOffset };
    }
  }
  // Handle [x1, y1, x2, y2]
  if (Array.isArray(rawBox) && rawBox.length === 4 && typeof rawBox[0] === "number") {
    const [x1, y1, x2, y2] = rawBox.map((v) => Number(v) || 0);
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2) + yOffset,
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
    };
  }
  // Handle PaddleOCR 4-point polygon [[x1,y1],[x2,y1],[x2,y2],[x1,y2]]
  if (Array.isArray(rawBox) && rawBox.length >= 4 && Array.isArray(rawBox[0])) {
    const xs = rawBox.map((pt) => Number((pt as number[])[0]) || 0);
    const ys = rawBox.map((pt) => Number((pt as number[])[1]) || 0);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      x: minX,
      y: minY + yOffset,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    };
  }
  return null;
}

export function normalizePpocrPayload(rawPayload: unknown, yOffset = 0): OcrRawLine[] {
  const outer = PpocrEndpointResponseSchema.safeParse(rawPayload);
  if (!outer.success) return [];

  const payload =
    outer.data.data && typeof outer.data.data === "object"
      ? PpocrEndpointResponseSchema.safeParse(outer.data.data).data ?? outer.data
      : outer.data;

  const lines: OcrRawLine[] = [];

  if (Array.isArray(payload.lines) && payload.lines.length > 0) {
    payload.lines.forEach((entry, index) => {
      const text = (entry.rawText ?? entry.text ?? entry.rec_text ?? "").trim();
      if (!text) return;
      const conf = clampConfidence(entry.confidence ?? entry.score ?? entry.rec_score, 0.85);
      const box = entry.boundingBox
        ? { ...entry.boundingBox, y: entry.boundingBox.y + yOffset }
        : extractBoundingBox(entry.box ?? entry.bbox, yOffset);
      const parsed = OcrRawLineSchema.safeParse({
        rawText: text,
        confidence: conf,
        boundingBox: box,
        sortOrder: index,
      });
      if (parsed.success) lines.push(parsed.data);
    });
  } else if (Array.isArray(payload.results) || Array.isArray(payload.result)) {
    const rawArr = payload.results ?? payload.result ?? [];
    const flatArr =
      rawArr.length === 1 && Array.isArray(rawArr[0]) && Array.isArray((rawArr[0] as unknown[])[0])
        ? (rawArr[0] as unknown[])
        : rawArr;

    flatArr.forEach((entry, index) => {
      if (Array.isArray(entry) && entry.length >= 2) {
        const box = extractBoundingBox(entry[0], yOffset);
        const rec = entry[1];
        const text = Array.isArray(rec) ? String(rec[0] ?? "").trim() : String(rec ?? "").trim();
        const score = Array.isArray(rec) ? clampConfidence(rec[1], 0.85) : 0.85;
        if (!text) return;
        const parsed = OcrRawLineSchema.safeParse({
          rawText: text,
          confidence: score,
          boundingBox: box,
          sortOrder: index,
        });
        if (parsed.success) lines.push(parsed.data);
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        const text = String(obj.text ?? obj.rawText ?? obj.rec_text ?? "").trim();
        if (!text) return;
        const score = clampConfidence(obj.confidence ?? obj.score ?? obj.rec_score, 0.85);
        const box = extractBoundingBox(obj.boundingBox ?? obj.box ?? obj.dt_box, yOffset);
        const parsed = OcrRawLineSchema.safeParse({
          rawText: text,
          confidence: score,
          boundingBox: box,
          sortOrder: index,
        });
        if (parsed.success) lines.push(parsed.data);
      }
    });
  } else if (Array.isArray(payload.rec_res)) {
    const boxes = Array.isArray(payload.dt_boxes) ? payload.dt_boxes : [];
    payload.rec_res.forEach((rec, index) => {
      const text = Array.isArray(rec) ? String(rec[0] ?? "").trim() : String(rec ?? "").trim();
      if (!text) return;
      const score = Array.isArray(rec) ? clampConfidence(rec[1], 0.85) : 0.85;
      const box = extractBoundingBox(boxes[index], yOffset);
      const parsed = OcrRawLineSchema.safeParse({
        rawText: text,
        confidence: score,
        boundingBox: box,
        sortOrder: index,
      });
      if (parsed.success) lines.push(parsed.data);
    });
  } else if (typeof payload.rawText === "string" || typeof payload.text === "string") {
    const fallbackConf = clampConfidence(payload.averageConfidence, 0.78);
    const split = (payload.rawText ?? payload.text ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    split.forEach((text, index) => {
      const parsed = OcrRawLineSchema.safeParse({
        rawText: text,
        confidence: fallbackConf,
        boundingBox: null,
        sortOrder: index,
      });
      if (parsed.success) lines.push(parsed.data);
    });
  }

  return lines;
}

/**
 * Groups OCR bounding boxes into natural horizontal receipt rows (top-to-bottom, left-to-right),
 * joining columns on the same visual row with spaces so tabular receipts parse cleanly.
 */
export function reconstructOrderedReceiptLines(lines: readonly OcrRawLine[]): {
  orderedLines: OcrRawLine[];
  joinedText: string;
} {
  if (lines.length === 0) return { orderedLines: [], joinedText: "" };

  const hasBoxes = lines.some((l) => Boolean(l.boundingBox));
  if (!hasBoxes) {
    const deduped: OcrRawLine[] = [];
    for (const line of lines) {
      if (deduped.length > 0 && deduped[deduped.length - 1].rawText === line.rawText) {
        continue;
      }
      deduped.push(line);
    }
    return {
      orderedLines: deduped,
      joinedText: deduped.map((l) => l.rawText).join("\n"),
    };
  }

  const withCenter = [...lines].sort((a, b) => {
    const ay = a.boundingBox ? a.boundingBox.y + a.boundingBox.height / 2 : (a.sortOrder ?? 0) * 20;
    const by = b.boundingBox ? b.boundingBox.y + b.boundingBox.height / 2 : (b.sortOrder ?? 0) * 20;
    if (Math.abs(ay - by) > 6) return ay - by;
    const ax = a.boundingBox?.x ?? 0;
    const bx = b.boundingBox?.x ?? 0;
    return ax - bx;
  });

  const rows: OcrRawLine[][] = [];
  for (const line of withCenter) {
    const cy = line.boundingBox ? line.boundingBox.y + line.boundingBox.height / 2 : Number.MAX_SAFE_INTEGER;
    const lineHeight = line.boundingBox?.height && line.boundingBox.height > 0 ? line.boundingBox.height : 18;
    const tolerance = Math.max(8, lineHeight * 0.55);

    const lastRow = rows[rows.length - 1];
    if (lastRow && line.boundingBox && lastRow[0].boundingBox) {
      const refCy = lastRow[0].boundingBox.y + lastRow[0].boundingBox.height / 2;
      if (Math.abs(cy - refCy) <= tolerance) {
        lastRow.push(line);
        continue;
      }
    }
    rows.push([line]);
  }

  const mergedRows: OcrRawLine[] = [];
  for (const row of rows) {
    row.sort((a, b) => (a.boundingBox?.x ?? 0) - (b.boundingBox?.x ?? 0));
    const rowText = row.map((r) => r.rawText).join(" ").replace(/\s+/g, " ").trim();
    if (!rowText) continue;
    // Skip exact duplicate line generated across 15% vertical tiling overlap
    if (
      mergedRows.length > 0 &&
      mergedRows[mergedRows.length - 1].rawText.toLowerCase() === rowText.toLowerCase()
    ) {
      continue;
    }
    const minConf = Math.min(...row.map((r) => r.confidence));
    const avgConf = row.reduce((sum, r) => sum + r.confidence, 0) / row.length;
    mergedRows.push({
      rawText: rowText,
      confidence: Number(((minConf * 0.4 + avgConf * 0.6)).toFixed(3)),
      boundingBox: row[0].boundingBox ?? null,
      sortOrder: mergedRows.length,
    });
  }

  return {
    orderedLines: mergedRows,
    joinedText: mergedRows.map((l) => l.rawText).join("\n"),
  };
}

export function detectNumericNominalCompleteness(text: string): boolean {
  if (!text.trim()) return false;
  return /(?:\d{1,3}(?:[.,]\d{3})+|\d{4,}|\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)|(?:rp\.?|@|x|×|=)\s*\d+)/i.test(
    text,
  );
}

export async function recognizeReceiptWithPpocrV5(params: {
  mimeType: string;
  imageBase64: string;
  tiles?: PpocrTileInput[];
}): Promise<PpocrNormalizedResult> {
  const config = getPpocrConfig();
  if (!config.endpointUrl) {
    return {
      ok: false,
      lines: [],
      joinedText: "",
      averageConfidence: 0,
      lineCount: 0,
      hasNumericNominal: false,
      isDegraded: true,
      fallbackTriggerReason: "ENDPOINT_NOT_CONFIGURED",
      errorMessage: "Endpoint PP-OCRv5 belum disetel.",
    };
  }

  const validUrl = validatePpocrEndpointUrl(config.endpointUrl);
  if (!validUrl) {
    return {
      ok: false,
      lines: [],
      joinedText: "",
      averageConfidence: 0,
      lineCount: 0,
      hasNumericNominal: false,
      isDegraded: true,
      fallbackTriggerReason: "INVALID_ENDPOINT_URL",
      errorMessage: "URL endpoint PP-OCRv5 tidak valid atau diblokir kebijakan keamanan.",
    };
  }

  const inputs: PpocrTileInput[] =
    params.tiles && params.tiles.length > 0
      ? params.tiles
      : [{ mimeType: params.mimeType, imageBase64: params.imageBase64 }];

  for (const tile of inputs) {
    if (!ALLOWED_IMAGE_MIME.has(tile.mimeType)) {
      return {
        ok: false,
        lines: [],
        joinedText: "",
        averageConfidence: 0,
        lineCount: 0,
        hasNumericNominal: false,
        isDegraded: true,
        fallbackTriggerReason: "INVALID_IMAGE_INPUT",
        errorMessage: "Format gambar tidak didukung PP-OCRv5.",
      };
    }
    if (estimateBase64DecodedBytes(tile.imageBase64) > MAX_PPOCR_DECODED_IMAGE_BYTES) {
      return {
        ok: false,
        lines: [],
        joinedText: "",
        averageConfidence: 0,
        lineCount: 0,
        hasNumericNominal: false,
        isDegraded: true,
        fallbackTriggerReason: "INVALID_IMAGE_INPUT",
        errorMessage: "Ukuran gambar melebihi batas maksimal 4 MB.",
      };
    }
  }

  const collectedLines: OcrRawLine[] = [];
  let yOffset = 0;

  for (const tile of inputs) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (config.apiToken) {
        headers.Authorization = `Bearer ${config.apiToken}`;
      }

      const response = await fetch(validUrl.toString(), {
        method: "POST",
        headers,
        body: JSON.stringify({
          mimeType: tile.mimeType,
          imageBase64: tile.imageBase64,
          image: `data:${tile.mimeType};base64,${tile.imageBase64}`,
          language: "id",
        }),
        signal: AbortSignal.timeout(config.timeoutMs),
      });

      if (!response.ok) {
        return {
          ok: false,
          lines: [],
          joinedText: "",
          averageConfidence: 0,
          lineCount: 0,
          hasNumericNominal: false,
          isDegraded: true,
          fallbackTriggerReason: "HTTP_ERROR",
          errorMessage: `PP-OCRv5 mengembalikan status HTTP ${response.status}.`,
        };
      }

      const jsonBody: unknown = await response.json();
      const tileLines = normalizePpocrPayload(jsonBody, yOffset);
      if (tileLines.length > 0) {
        collectedLines.push(...tileLines);
        const maxBottom = tileLines.reduce((maxY, l) => {
          const bottom = l.boundingBox ? l.boundingBox.y + l.boundingBox.height : yOffset;
          return Math.max(maxY, bottom);
        }, yOffset);
        yOffset = maxBottom + 40;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isTimeout =
        (error instanceof DOMException && error.name === "TimeoutError") ||
        (error instanceof Error && error.name === "AbortError") ||
        /timeout|aborted/i.test(msg);

      return {
        ok: false,
        lines: [],
        joinedText: "",
        averageConfidence: 0,
        lineCount: 0,
        hasNumericNominal: false,
        isDegraded: true,
        fallbackTriggerReason: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        errorMessage: isTimeout
          ? "PP-OCRv5 melebihi batas waktu."
          : "Koneksi ke layanan PP-OCRv5 terputus.",
      };
    }
  }

  if (collectedLines.length === 0) {
    return {
      ok: false,
      lines: [],
      joinedText: "",
      averageConfidence: 0,
      lineCount: 0,
      hasNumericNominal: false,
      isDegraded: true,
      fallbackTriggerReason: "EMPTY_TEXT",
      errorMessage: "PP-OCRv5 tidak mendeteksi baris teks pada gambar.",
    };
  }

  const { orderedLines, joinedText } = reconstructOrderedReceiptLines(collectedLines);
  const averageConfidence = Number(
    (
      orderedLines.reduce((sum, l) => sum + l.confidence, 0) /
      Math.max(1, orderedLines.length)
    ).toFixed(3),
  );
  const hasNumericNominal = detectNumericNominalCompleteness(joinedText);

  let fallbackTriggerReason: PpocrFallbackReason | undefined;
  let isDegraded = false;
  if (averageConfidence < config.confidenceThreshold) {
    isDegraded = true;
    fallbackTriggerReason = "LOW_CONFIDENCE";
  } else if (!hasNumericNominal) {
    isDegraded = true;
    fallbackTriggerReason = "NO_NOMINAL_DETECTED";
  }

  return {
    ok: true,
    lines: orderedLines,
    joinedText,
    averageConfidence,
    lineCount: orderedLines.length,
    hasNumericNominal,
    isDegraded,
    ...(fallbackTriggerReason ? { fallbackTriggerReason } : {}),
  };
}
