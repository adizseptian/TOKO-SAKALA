import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type { ReceiptOcrRequestInput } from "./contracts.js";

const DEFAULT_RECEIPT_MODELS = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"] as const;
const GEMINI_TIMEOUT_MS = 28_000;

export function getThinkingConfigForModel(modelName: string): { thinkingLevel: ThinkingLevel } | undefined {
  if (modelName === "gemini-3.1-flash-lite") {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (modelName.startsWith("gemini-4-")) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

export interface ServerReceiptOcrItem {
  rawName: string;
  cleanName: string;
  suggestedCategory: "Makanan" | "Minuman" | "Snack" | "Seduhan" | "Rokok" | "Lainnya";
  packagingUnit: string | null;
  jumlahKemasanDibeli: number;
  isiPerKemasanPcs: number | null;
  isPackSizeExplicit: boolean;
  modalPerKemasan: number | null;
  rowSubtotal: number | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

export interface ServerReceiptOcrResponse {
  provider: "gemini";
  modelUsed?: string;
  supplierName: string | null;
  receiptDate: string | null;
  grandTotal: number | null;
  items: ServerReceiptOcrItem[];
}

const RECEIPT_SYSTEM_INSTRUCTION = [
  "Kamu adalah pembaca nota/kwitansi grosir warung Indonesia (TOKO SAKALA).",
  "Ekstrak informasi nota apa adanya tanpa mengarang angka.",
  "Aturan ketat:",
  "1. suggestedCategory wajib salah satu: Makanan, Minuman, Snack, Seduhan, Rokok, Lainnya.",
  "2. packagingUnit normalisasikan jika cocok ke: Dus, Pack, Toples, Renceng, Ball, Karton, Eceran (1 pcs). Singkatan lsn/lusin -> Pack dengan isiPerKemasanPcs = 12.",
  "3. isiPerKemasanPcs diisi jika tertulis di nota (misal @24, isi 40, 12pcs) atau 12 untuk lusin atau 1 untuk eceran; jika tidak tertulis, isi null dan isPackSizeExplicit = false.",
  "4. Semua nominal Rupiah sebagai integer positif tanpa titik/koma. Jangan pernah menebak harga jual toko.",
].join("\n");

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (cachedClient?.apiKey === apiKey) return cachedClient.client;
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  cachedClient = { apiKey, client };
  return client;
}

function getCandidateModels(): string[] {
  const configured = process.env.GEMINI_RECEIPT_MODEL?.trim();
  const list = configured
    ? [configured, ...DEFAULT_RECEIPT_MODELS]
    : [...DEFAULT_RECEIPT_MODELS];
  return Array.from(new Set(list));
}

export class ReceiptOcrUpstreamError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const RATE_WINDOW_MINUTE_MS = 60_000;
const RATE_MAX_PER_MINUTE = 12;
const RATE_WINDOW_DAY_MS = 86_400_000;
const RATE_MAX_PER_DAY = 120;
const rateBuckets = new Map<string, { minute: number[]; day: number[] }>();

export function checkReceiptOcrRateLimit(
  clientKey: string,
  nowMs = Date.now(),
): { allowed: boolean; retryAfterSec?: number } {
  const key = clientKey || "default";
  const bucket = rateBuckets.get(key) ?? { minute: [], day: [] };
  bucket.minute = bucket.minute.filter((ts) => nowMs - ts < RATE_WINDOW_MINUTE_MS);
  bucket.day = bucket.day.filter((ts) => nowMs - ts < RATE_WINDOW_DAY_MS);

  if (bucket.minute.length >= RATE_MAX_PER_MINUTE) {
    const oldest = bucket.minute[0] ?? nowMs;
    rateBuckets.set(key, bucket);
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((RATE_WINDOW_MINUTE_MS - (nowMs - oldest)) / 1000)),
    };
  }
  if (bucket.day.length >= RATE_MAX_PER_DAY) {
    const oldest = bucket.day[0] ?? nowMs;
    rateBuckets.set(key, bucket);
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((RATE_WINDOW_DAY_MS - (nowMs - oldest)) / 1000)),
    };
  }

  bucket.minute.push(nowMs);
  bucket.day.push(nowMs);
  if (rateBuckets.size > 512) {
    const firstKey = rateBuckets.keys().next().value;
    if (firstKey) rateBuckets.delete(firstKey);
  }
  rateBuckets.set(key, bucket);
  return { allowed: true };
}

export function resetReceiptOcrRateLimitsForTest(): void {
  rateBuckets.clear();
}

export async function analyzeReceiptWithGemini(
  input: ReceiptOcrRequestInput,
): Promise<ServerReceiptOcrResponse> {
  const client = getGeminiClient();
  if (!client) {
    throw new ReceiptOcrUpstreamError(
      503,
      "GEMINI_API_KEY_NOT_CONFIGURED",
      "GEMINI_API_KEY belum disetel di server.",
    );
  }

  const promptText = input.mode === "image"
    ? "Baca foto nota belanja ini. Ekstrak nama toko/supplier, tanggal nota (YYYY-MM-DD), grand total, serta setiap baris barang (nama asli, nama bersih, kategori, satuan kemasan, jumlah beli, isi per kemasan bila tertulis, harga modal per kemasan, dan subtotal baris)."
    : `Baca teks nota / pesan belanja supplier berikut dan ekstrak ke JSON terstruktur:\n\n${input.text}`;

  const contents =
    input.mode === "image"
      ? {
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.imageBase64,
              },
            },
            { text: promptText },
          ],
        }
      : promptText;

  const candidateModels = getCandidateModels();
  let lastError: unknown = null;

  for (const modelName of candidateModels) {
    try {
      const response = await client.models.generateContent({
        model: modelName,
        contents,
        config: {
          abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
          systemInstruction: RECEIPT_SYSTEM_INSTRUCTION,
          ...(getThinkingConfigForModel(modelName)
            ? { thinkingConfig: getThinkingConfigForModel(modelName) }
            : {}),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              supplierName: { type: Type.STRING, nullable: true },
              receiptDate: { type: Type.STRING, nullable: true },
              grandTotal: { type: Type.INTEGER, nullable: true },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    rawName: { type: Type.STRING },
                    cleanName: { type: Type.STRING },
                    suggestedCategory: {
                      type: Type.STRING,
                      enum: ["Makanan", "Minuman", "Snack", "Seduhan", "Rokok", "Lainnya"],
                    },
                    packagingUnit: { type: Type.STRING, nullable: true },
                    jumlahKemasanDibeli: { type: Type.INTEGER },
                    isiPerKemasanPcs: { type: Type.INTEGER, nullable: true },
                    isPackSizeExplicit: { type: Type.BOOLEAN },
                    modalPerKemasan: { type: Type.INTEGER, nullable: true },
                    rowSubtotal: { type: Type.INTEGER, nullable: true },
                    confidence: { type: Type.STRING, enum: ["HIGH", "MEDIUM", "LOW"] },
                  },
                  required: ["rawName", "cleanName", "suggestedCategory", "jumlahKemasanDibeli"],
                },
              },
            },
            required: ["items"],
          },
        },
      });

      const rawJson = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawJson) as Partial<ServerReceiptOcrResponse>;
      const items = Array.isArray(parsed.items) ? parsed.items : [];

      return {
        provider: "gemini",
        modelUsed: modelName,
        supplierName: typeof parsed.supplierName === "string" && parsed.supplierName.trim() ? parsed.supplierName.trim() : null,
        receiptDate: typeof parsed.receiptDate === "string" && parsed.receiptDate.trim() ? parsed.receiptDate.trim() : null,
        grandTotal: typeof parsed.grandTotal === "number" && Number.isFinite(parsed.grandTotal) && parsed.grandTotal > 0 ? Math.round(parsed.grandTotal) : null,
        items: items.map((item) => ({
          rawName: String(item.rawName || item.cleanName || "Item Nota"),
          cleanName: String(item.cleanName || item.rawName || "Item Nota"),
          suggestedCategory: item.suggestedCategory || "Lainnya",
          packagingUnit: item.packagingUnit ?? null,
          jumlahKemasanDibeli: Math.max(1, Math.trunc(Number(item.jumlahKemasanDibeli) || 1)),
          isiPerKemasanPcs:
            item.isiPerKemasanPcs !== null &&
            item.isiPerKemasanPcs !== undefined &&
            Number.isFinite(Number(item.isiPerKemasanPcs)) &&
            Number(item.isiPerKemasanPcs) >= 1
              ? Math.trunc(Number(item.isiPerKemasanPcs))
              : null,
          isPackSizeExplicit: Boolean(item.isPackSizeExplicit),
          modalPerKemasan:
            item.modalPerKemasan !== null &&
            item.modalPerKemasan !== undefined &&
            Number.isFinite(Number(item.modalPerKemasan)) &&
            Number(item.modalPerKemasan) > 0
              ? Math.round(Number(item.modalPerKemasan))
              : null,
          rowSubtotal:
            item.rowSubtotal !== null &&
            item.rowSubtotal !== undefined &&
            Number.isFinite(Number(item.rowSubtotal)) &&
            Number(item.rowSubtotal) > 0
              ? Math.round(Number(item.rowSubtotal))
              : null,
          confidence: item.confidence === "HIGH" || item.confidence === "LOW" ? item.confidence : "MEDIUM",
        })),
      };
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      // Auth/credential error will fail on all models; fail immediately.
      if (/403|401|PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)) {
        throw new ReceiptOcrUpstreamError(502, "GEMINI_API_KEY_INVALID", "Kunci API Gemini belum aktif atau ditolak.");
      }
      // On model 400/404/unsupported, transient 5xx, or rate limit on one model, try next free-tier model.
      const isRetryableModel = /400|INVALID_ARGUMENT|404|NOT_FOUND|429|RESOURCE_EXHAUSTED|quota|timeout|AbortError|500|502|503|UNAVAILABLE|INTERNAL/i.test(msg);
      if (!isRetryableModel) {
        break;
      }
    }
  }

  if (lastError instanceof ReceiptOcrUpstreamError) throw lastError;
  const msg = lastError instanceof Error ? lastError.message : String(lastError ?? "");
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    throw new ReceiptOcrUpstreamError(429, "GEMINI_RATE_LIMIT", "Kuota gratis Gemini sedang penuh.");
  }
  if (/timeout|AbortError/i.test(msg)) {
    throw new ReceiptOcrUpstreamError(504, "GEMINI_TIMEOUT", "Pembacaan AI melebihi batas waktu. Memakai pembaca lokal.");
  }
  throw new ReceiptOcrUpstreamError(502, "GEMINI_UPSTREAM_FAILED", "Gagal membaca nota dengan Gemini.");
}
