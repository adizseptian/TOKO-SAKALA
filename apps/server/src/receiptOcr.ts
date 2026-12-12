import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type { ReceiptOcrRequestInput } from "./contracts.js";
import { runHybridReceiptOcr } from "./ocr/hybridOrchestrator.js";
import type { ParsedReceiptDraft } from "./ocr/receiptLineParser.js";

const DEFAULT_RECEIPT_MODELS = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"] as const;
const DEFAULT_GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const DEFAULT_GROQ_TEXT_MODEL = "llama-3.3-70b-versatile";
const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";
const GEMINI_TIMEOUT_MS = 28_000;
const GROQ_TIMEOUT_MS = 25_000;

export function getThinkingConfigForModel(
  modelName: string,
): { thinkingLevel: ThinkingLevel } | { thinkingBudget: number } | undefined {
  if (modelName === "gemini-3.1-flash-lite") {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (modelName.startsWith("gemini-4-")) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  if (modelName.startsWith("gemini-2.5-")) {
    return { thinkingBudget: 0 };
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
  extraLoosePcs?: number;
  isFreeBonus?: boolean;
  needsThousandsSuggestion?: boolean;
  shorthandDecimalModal?: number | null;
  modalPerKemasan: number | null;
  rowSubtotal: number | null;
  confidenceScore?: number;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  needsReview?: boolean;
  mathMismatchReason?: string | null;
}

export interface ServerReceiptOcrResponse {
  provider: "ppocrv5" | "gemini" | "groq" | "ocrspace" | "hybrid";
  extractionSource?: "ppocrv5" | "free-tier-fallback" | "hybrid";
  modelUsed?: string;
  supplierName: string | null;
  receiptDate: string | null;
  grandTotal: number | null;
  discountTotal?: number | null;
  extraFeeTotal?: number | null;
  averageConfidence?: number;
  hasValidNumericLines?: boolean;
  fallbackTriggered?: boolean;
  fallbackReason?: string | null;
  parseNotice?: string | null;
  rawText?: string | null;
  items: ServerReceiptOcrItem[];
}

const RECEIPT_SYSTEM_INSTRUCTION = [
  "Kamu adalah pembaca nota/kwitansi grosir warung Indonesia (TOKO SAKALA).",
  "Ekstrak informasi nota apa adanya secara presisi tanpa mengarang angka.",
  "Pahami 5 ekosistem cetak Indonesia:",
  "(1) Struk Thermal POS 58/80mm;",
  "(2) Impact Dot-Matrix NCR — abaikan garis tabel vertikal '|' atau border pracetak yang menempel pada digit pertama angka;",
  "(3) Faktur Komputer/PDF — pisahkan kode SKU/barcode 8-13 digit di kolom kiri agar tidak terbaca sebagai kuantitas;",
  "(4) Slip EDC/ATM;",
  "(5) Bon Kontan Tulisan Tangan + Stempel Karet — abaikan stempel LUNAS/BON/TITIP dan angka yang dicoret.",
  "Aturan ketat & Self-Healing:",
  "1. suggestedCategory wajib salah satu: Makanan, Minuman, Snack, Seduhan, Rokok, Lainnya.",
  "2. packagingUnit normalkan ke: Dus, Pack, Toples, Renceng, Ball, Karton, Eceran (1 pcs). Alias grosir: DSN/DS->Dus, KRT/CTN/BOX/GRS->Karton, PAK/SLP/LSN/DZ/KDI->Pack, TPL->Toples, RCG/RTG->Renceng, BAL/SAK/ZAK/KRG->Ball, PCS/BH/BTR/BKS/BTL/SCH/KLG/PCH/JRG/GLN->Eceran (1 pcs).",
  "3. isiPerKemasanPcs diisi jika tertera di nota (@24, isi 40, 12pcs) atau 12 untuk LSN/DZ, 10 untuk SLP, 20 untuk KDI, 144 untuk GRS, atau 1 untuk Eceran; jika tidak tertera, isi null dan isPackSizeExplicit = false.",
  "4. Self-Healing Math: Sebelum mengembalikan JSON, periksa jumlahKemasanDibeli * modalPerKemasan terhadap rowSubtotal. Jika berbeda karena salah baca digit mirip (0/O, 1/I/l/|, 8/B, 5/S, 2/Z, 6/G), baca ulang piksel angka baris tersebut dan perbaiki.",
  "5. Jika menerima beberapa potongan gambar vertikal (Vertical Tiling), gabungkan daftar barang secara berurutan tanpa menduplikasi barang yang berada pada area overlap 15%.",
  "6. Barang bonus (10+1, F.O.C, BNS, GRATIS, atau Rp 0) tetap diekstrak dengan isFreeBonus = true dan modalPerKemasan = 0.",
  "7. Notasi pecahan kemasan (misal '2/6' atau '2 dsn + 6 pcs') diekstrak sebagai jumlahKemasanDibeli = 2 dan extraLoosePcs = 6.",
  "8. Semua nominal Rupiah adalah integer non-negatif tanpa titik/koma. Jangan pernah menebak harga jual toko.",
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

export function getCandidateGeminiModels(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || process.env.GEMINI_RECEIPT_MODEL?.trim();
  const secondary = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const list = [
    ...(primary ? [primary] : []),
    ...(secondary ? [secondary] : []),
    ...DEFAULT_RECEIPT_MODELS,
  ];
  return Array.from(new Set(list));
}

function buildCatalogPromptHint(catalogNames?: readonly string[]): string {
  if (!Array.isArray(catalogNames) || catalogNames.length === 0) return "";
  const trimmed = catalogNames
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, 200);
  if (trimmed.length === 0) return "";
  return `\n\nDaftar produk aktif di katalog toko (gunakan sebagai acuan ekspansi singkatan jika cocok): ${trimmed.join(", ")}`;
}

function sanitizeServerItems(rawItems: unknown): ServerReceiptOcrItem[] {
  if (!Array.isArray(rawItems)) return [];
  const allowedCategories = new Set(["Makanan", "Minuman", "Snack", "Seduhan", "Rokok", "Lainnya"]);

  return rawItems.map((rawItem) => {
    const item = (rawItem && typeof rawItem === "object" ? rawItem : {}) as Partial<ServerReceiptOcrItem>;
    const rawCat = typeof item.suggestedCategory === "string" ? item.suggestedCategory.trim() : "Lainnya";
    const suggestedCategory = (allowedCategories.has(rawCat) ? rawCat : "Lainnya") as ServerReceiptOcrItem["suggestedCategory"];
    const isFreeBonus = Boolean(item.isFreeBonus) || item.modalPerKemasan === 0;

    return {
      rawName: String(item.rawName || item.cleanName || "Item Nota"),
      cleanName: String(item.cleanName || item.rawName || "Item Nota"),
      suggestedCategory,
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
      ...(typeof item.extraLoosePcs === "number" && Number.isFinite(item.extraLoosePcs) && item.extraLoosePcs > 0
        ? { extraLoosePcs: Math.trunc(item.extraLoosePcs) }
        : {}),
      ...(isFreeBonus ? { isFreeBonus: true } : {}),
      modalPerKemasan: isFreeBonus
        ? 0
        : item.modalPerKemasan !== null &&
            item.modalPerKemasan !== undefined &&
            Number.isFinite(Number(item.modalPerKemasan)) &&
            Number(item.modalPerKemasan) > 0
          ? Math.round(Number(item.modalPerKemasan))
          : null,
      rowSubtotal: isFreeBonus
        ? 0
        : item.rowSubtotal !== null &&
            item.rowSubtotal !== undefined &&
            Number.isFinite(Number(item.rowSubtotal)) &&
            Number(item.rowSubtotal) > 0
          ? Math.round(Number(item.rowSubtotal))
          : null,
      confidence: item.confidence === "HIGH" || item.confidence === "LOW" ? item.confidence : "MEDIUM",
    };
  });
}

function normalizeParsedOcrPayload(
  parsed: Record<string, unknown>,
  provider: "gemini" | "groq",
  modelUsed: string,
): ServerReceiptOcrResponse {
  const numOrNull = (val: unknown): number | null =>
    typeof val === "number" && Number.isFinite(val) && val > 0 ? Math.round(val) : null;

  return {
    provider,
    modelUsed,
    supplierName: typeof parsed.supplierName === "string" && parsed.supplierName.trim() ? parsed.supplierName.trim() : null,
    receiptDate: typeof parsed.receiptDate === "string" && parsed.receiptDate.trim() ? parsed.receiptDate.trim() : null,
    grandTotal: numOrNull(parsed.grandTotal),
    ...(numOrNull(parsed.discountTotal) ? { discountTotal: numOrNull(parsed.discountTotal) } : {}),
    ...(numOrNull(parsed.extraFeeTotal) ? { extraFeeTotal: numOrNull(parsed.extraFeeTotal) } : {}),
    items: sanitizeServerItems(parsed.items),
  };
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

export async function analyzeReceiptWithGroq(
  input: ReceiptOcrRequestInput,
): Promise<ServerReceiptOcrResponse | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return null;

  const modelName =
    process.env.GROQ_VISION_MODEL?.trim() ||
    (input.mode === "image" ? DEFAULT_GROQ_VISION_MODEL : DEFAULT_GROQ_TEXT_MODEL);

  const catalogHint = buildCatalogPromptHint(input.catalogNames);
  const jsonContractHint =
    "Balas HANYA JSON valid berbentuk { supplierName, receiptDate, grandTotal, discountTotal, extraFeeTotal, items: [{ rawName, cleanName, suggestedCategory, packagingUnit, jumlahKemasanDibeli, isiPerKemasanPcs, isPackSizeExplicit, extraLoosePcs, isFreeBonus, modalPerKemasan, rowSubtotal, confidence }] }.";

  const userContent =
    input.mode === "image"
      ? [
          ...(input.tiles && input.tiles.length > 1
            ? input.tiles.map((tile) => ({
                type: "image_url" as const,
                image_url: { url: `data:${tile.mimeType};base64,${tile.imageBase64}` },
              }))
            : [
                {
                  type: "image_url" as const,
                  image_url: { url: `data:${input.mimeType};base64,${input.imageBase64}` },
                },
              ]),
          {
            type: "text" as const,
            text: `Baca seluruh item nota belanja ini.${catalogHint}\n${jsonContractHint}`,
          },
        ]
      : `Baca teks nota belanja berikut dan ekstrak JSON terstruktur:${catalogHint}\n${jsonContractHint}\n\n${input.text}`;

  const res = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${groqKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelName,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: RECEIPT_SYSTEM_INSTRUCTION },
        { role: "user", content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new ReceiptOcrUpstreamError(res.status, "GROQ_UPSTREAM_FAILED", "Layanan Groq gagal membaca nota.");
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data?.choices?.[0]?.message?.content?.trim() || "{}";
  const parsed = JSON.parse(content) as Record<string, unknown>;
  return normalizeParsedOcrPayload(parsed, "groq", modelName);
}

export async function analyzeReceiptWithGemini(
  input: ReceiptOcrRequestInput,
): Promise<ServerReceiptOcrResponse> {
  const client = getGeminiClient();
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());

  if (!client) {
    if (groqConfigured) {
      const groqRes = await analyzeReceiptWithGroq(input);
      if (groqRes) return groqRes;
    }
    throw new ReceiptOcrUpstreamError(
      503,
      "GEMINI_API_KEY_NOT_CONFIGURED",
      "GEMINI_API_KEY belum disetel di server.",
    );
  }

  const catalogHint = buildCatalogPromptHint(input.catalogNames);
  const promptText =
    input.mode === "image"
      ? `Baca foto nota belanja ini (gabungkan potongan tanpa duplikasi bila multi-gambar). Ekstrak nama toko/supplier, tanggal nota (YYYY-MM-DD), grand total, diskon/ongkir nota bila ada, serta setiap baris barang (nama asli, nama bersih, kategori, satuan kemasan, jumlah beli, isi per kemasan bila tertulis, pecahan pcs ekstra bila ada, flag bonus, harga modal per kemasan, dan subtotal baris).${catalogHint}`
      : `Baca teks nota / pesan belanja supplier berikut dan ekstrak ke JSON terstruktur:${catalogHint}\n\n${input.text}`;

  const imageParts =
    input.mode === "image"
      ? input.tiles && input.tiles.length > 1
        ? input.tiles.map((tile) => ({
            inlineData: {
              mimeType: tile.mimeType,
              data: tile.imageBase64,
            },
          }))
        : [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.imageBase64,
              },
            },
          ]
      : [];

  const contents =
    input.mode === "image"
      ? {
          parts: [...imageParts, { text: promptText }],
        }
      : promptText;

  const candidateModels = getCandidateGeminiModels();
  let lastError: unknown = null;

  for (const modelName of candidateModels) {
    try {
      const thinkingConfig = getThinkingConfigForModel(modelName);
      const response = await client.models.generateContent({
        model: modelName,
        contents,
        config: {
          abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
          systemInstruction: RECEIPT_SYSTEM_INSTRUCTION,
          ...(thinkingConfig ? { thinkingConfig } : {}),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              supplierName: { type: Type.STRING, nullable: true },
              receiptDate: { type: Type.STRING, nullable: true },
              grandTotal: { type: Type.INTEGER, nullable: true },
              discountTotal: { type: Type.INTEGER, nullable: true },
              extraFeeTotal: { type: Type.INTEGER, nullable: true },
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
                    extraLoosePcs: { type: Type.INTEGER, nullable: true },
                    isFreeBonus: { type: Type.BOOLEAN, nullable: true },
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
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      return normalizeParsedOcrPayload(parsed, "gemini", modelName);
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      if (/403|401|PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)) {
        if (groqConfigured) {
          try {
            const groqRes = await analyzeReceiptWithGroq(input);
            if (groqRes) return groqRes;
          } catch {
            // Fall through to Gemini key error
          }
        }
        throw new ReceiptOcrUpstreamError(502, "GEMINI_API_KEY_INVALID", "Kunci API Gemini belum aktif atau ditolak.");
      }
      const isRetryableModel = /400|INVALID_ARGUMENT|404|NOT_FOUND|429|RESOURCE_EXHAUSTED|quota|timeout|AbortError|500|502|503|UNAVAILABLE|INTERNAL/i.test(msg);
      if (!isRetryableModel) {
        break;
      }
    }
  }

  // Optional Groq Free Tier cloud fallback before handing back to client Tesseract/Text parser
  if (groqConfigured) {
    try {
      const groqRes = await analyzeReceiptWithGroq(input);
      if (groqRes) return groqRes;
    } catch {
      // Preserve Gemini upstream error below so browser triggers local Tesseract/WA parser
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
  throw new ReceiptOcrUpstreamError(502, "GEMINI_UPSTREAM_FAILED", "Gagal membaca nota dengan AI.");
}

export async function analyzeReceiptHybrid(
  input: ReceiptOcrRequestInput,
): Promise<ParsedReceiptDraft> {
  return runHybridReceiptOcr(input, {
    analyzeFreeTierVision: async (req) => {
      const res = await analyzeReceiptWithGemini(req);
      return {
        provider: res.provider === "groq" ? "groq" : "gemini",
        modelUsed: res.modelUsed,
        supplierName: res.supplierName,
        receiptDate: res.receiptDate,
        grandTotal: res.grandTotal,
        discountTotal: res.discountTotal,
        extraFeeTotal: res.extraFeeTotal,
        items: res.items,
      };
    },
  });
}
