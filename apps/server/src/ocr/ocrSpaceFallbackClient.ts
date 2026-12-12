import { z } from "zod";
import {
  parseOcrLinesToDraft,
  type OcrRawLine,
  type ParsedReceiptDraft,
} from "./receiptLineParser.js";

const OCRSPACE_ENDPOINT_URL = "https://api.ocr.space/parse/image";
const DEFAULT_OCRSPACE_TIMEOUT_MS = 10_000;
const MAX_OCRSPACE_BYTES = 1_024_000;
const ALLOWED_MIME = new Set(["image/webp", "image/jpeg", "image/png"]);

const OcrSpaceParsedResultSchema = z.object({
  ParsedText: z.string().optional(),
  ErrorMessage: z.string().optional(),
  FileParseExitCode: z.number().optional(),
});

const OcrSpaceResponseSchema = z.object({
  OCRExitCode: z.number().optional(),
  IsErroredOnProcessing: z.boolean().optional(),
  ErrorMessage: z.union([z.string(), z.array(z.string())]).optional(),
  ParsedResults: z.array(OcrSpaceParsedResultSchema).optional(),
});

export interface OcrSpaceFallbackResult {
  ok: boolean;
  draft: ParsedReceiptDraft | null;
  reason?: string;
  errorMessage?: string;
}

function estimateBase64DecodedBytes(base64: string): number {
  const stripped = base64.replace(/\s+/g, "");
  const padding = stripped.endsWith("==") ? 2 : stripped.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((stripped.length * 3) / 4) - padding);
}

export async function recognizeReceiptWithOcrSpace(params: {
  mimeType: string;
  imageBase64: string;
  tiles?: Array<{ mimeType: string; imageBase64: string }>;
  confidenceThreshold?: number;
}): Promise<OcrSpaceFallbackResult> {
  const apiKey = process.env.OCRSPACE_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      draft: null,
      reason: "OCRSPACE_NOT_CONFIGURED",
      errorMessage: "OCRSPACE_API_KEY belum disetel.",
    };
  }

  const rawTimeout = Number(process.env.OCRSPACE_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 2_000 && rawTimeout <= 25_000
      ? Math.round(rawTimeout)
      : DEFAULT_OCRSPACE_TIMEOUT_MS;

  const tiles =
    params.tiles && params.tiles.length > 0
      ? params.tiles.slice(0, 3)
      : [{ mimeType: params.mimeType, imageBase64: params.imageBase64 }];

  const allLines: OcrRawLine[] = [];

  for (const tile of tiles) {
    if (!ALLOWED_MIME.has(tile.mimeType)) {
      return {
        ok: false,
        draft: null,
        reason: "INVALID_MIME",
        errorMessage: "Format gambar tidak didukung OCR.space.",
      };
    }
    if (estimateBase64DecodedBytes(tile.imageBase64) > MAX_OCRSPACE_BYTES) {
      return {
        ok: false,
        draft: null,
        reason: "PAYLOAD_TOO_LARGE_FOR_FREE_TIER",
        errorMessage: "Ukuran foto melebihi batas 1 MB paket gratis OCR.space.",
      };
    }

    try {
      const form = new FormData();
      form.append("base64Image", `data:${tile.mimeType};base64,${tile.imageBase64}`);
      form.append("language", "eng");
      form.append("isOverlayRequired", "false");
      form.append("scale", "true");
      form.append("isTable", "true");
      form.append("OCREngine", "2");

      const response = await fetch(OCRSPACE_ENDPOINT_URL, {
        method: "POST",
        headers: {
          apikey: apiKey,
        },
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 || response.status === 403) {
        return {
          ok: false,
          draft: null,
          reason: "OCRSPACE_RATE_LIMIT",
          errorMessage: "Kuota gratis OCR.space sementara penuh.",
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          draft: null,
          reason: `OCRSPACE_HTTP_${response.status}`,
          errorMessage: `OCR.space mengembalikan HTTP ${response.status}.`,
        };
      }

      const rawJson: unknown = await response.json();
      const parsed = OcrSpaceResponseSchema.safeParse(rawJson);
      if (!parsed.success) {
        return {
          ok: false,
          draft: null,
          reason: "OCRSPACE_INVALID_RESPONSE",
          errorMessage: "Format respons OCR.space tidak dikenali.",
        };
      }

      if (parsed.data.IsErroredOnProcessing) {
        const errMsg = Array.isArray(parsed.data.ErrorMessage)
          ? parsed.data.ErrorMessage.join("; ")
          : parsed.data.ErrorMessage || "Gagal memproses di OCR.space.";
        return {
          ok: false,
          draft: null,
          reason: "OCRSPACE_PROCESSING_ERROR",
          errorMessage: errMsg,
        };
      }

      const parsedText = (parsed.data.ParsedResults ?? [])
        .map((r) => r.ParsedText ?? "")
        .join("\n")
        .trim();

      if (parsedText) {
        const splitLines = parsedText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);

        for (const text of splitLines) {
          if (
            allLines.length > 0 &&
            allLines[allLines.length - 1].rawText.toLowerCase() === text.toLowerCase()
          ) {
            continue;
          }
          allLines.push({
            rawText: text,
            confidence: 0.74,
            boundingBox: null,
            sortOrder: allLines.length,
          });
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isTimeout =
        (error instanceof DOMException && error.name === "TimeoutError") ||
        (error instanceof Error && error.name === "AbortError") ||
        /timeout|aborted/i.test(msg);
      return {
        ok: false,
        draft: null,
        reason: isTimeout ? "OCRSPACE_TIMEOUT" : "OCRSPACE_NETWORK_ERROR",
        errorMessage: isTimeout
          ? "OCR.space melebihi batas waktu."
          : "Koneksi ke OCR.space gagal.",
      };
    }
  }

  if (allLines.length === 0) {
    return {
      ok: false,
      draft: null,
      reason: "OCRSPACE_EMPTY_TEXT",
      errorMessage: "OCR.space tidak mendeteksi teks pada foto.",
    };
  }

  const draft = parseOcrLinesToDraft(allLines, {
    extractionSource: "free-tier-fallback",
    provider: "ocrspace",
    modelUsed: "ocr-space-engine-2",
    confidenceThreshold: params.confidenceThreshold ?? 0.65,
    fallbackTriggered: true,
    fallbackReason: "SELECTIVE_FREE_TIER_FALLBACK",
  });

  return {
    ok: true,
    draft,
  };
}
