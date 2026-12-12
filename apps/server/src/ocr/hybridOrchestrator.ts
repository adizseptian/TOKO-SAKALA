import type { ReceiptOcrRequestInput } from "../contracts.js";
import { recognizeReceiptWithOcrSpace } from "./ocrSpaceFallbackClient.js";
import {
  getPpocrConfig,
  recognizeReceiptWithPpocrV5,
  type PpocrNormalizedResult,
} from "./ppocrClient.js";
import {
  computeServerMathMismatch,
  mapProductCategory,
  parseOcrLinesToDraft,
  ParsedReceiptDraftSchema,
  type ParsedReceiptDraft,
  type ParsedReceiptItem,
} from "./receiptLineParser.js";

export interface FreeTierFallbackItemInput {
  rawName: string;
  cleanName: string;
  suggestedCategory: "Makanan" | "Minuman" | "Snack" | "Seduhan" | "Rokok" | "Lainnya";
  packagingUnit: string | null;
  jumlahKemasanDibeli: number;
  isiPerKemasanPcs: number | null;
  isPackSizeExplicit: boolean;
  extraLoosePcs?: number;
  isFreeBonus?: boolean;
  modalPerKemasan: number | null;
  rowSubtotal: number | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

export interface FreeTierFallbackPayload {
  provider: "gemini" | "groq";
  modelUsed?: string;
  supplierName: string | null;
  receiptDate: string | null;
  grandTotal: number | null;
  discountTotal?: number | null;
  extraFeeTotal?: number | null;
  items: FreeTierFallbackItemInput[];
}

export type FreeTierVisionAnalyzer = (
  input: ReceiptOcrRequestInput,
) => Promise<FreeTierFallbackPayload>;

function mapConfidenceLabelToScore(label: "HIGH" | "MEDIUM" | "LOW"): number {
  if (label === "HIGH") return 0.9;
  if (label === "LOW") return 0.55;
  return 0.74;
}

export function normalizeFallbackPayloadToDraft(
  payload: FreeTierFallbackPayload,
  confidenceThreshold: number,
  fallbackReason: string,
): ParsedReceiptDraft {
  const items: ParsedReceiptItem[] = payload.items.map((raw) => {
    const score = mapConfidenceLabelToScore(raw.confidence);
    const isFree = Boolean(raw.isFreeBonus) || raw.modalPerKemasan === 0;
    const qty = Math.max(1, Math.trunc(raw.jumlahKemasanDibeli || 1));
    const modal = isFree
      ? 0
      : raw.modalPerKemasan !== null && raw.modalPerKemasan > 0
        ? Math.round(raw.modalPerKemasan)
        : null;
    const rowSubtotal = isFree
      ? 0
      : raw.rowSubtotal !== null && raw.rowSubtotal > 0
        ? Math.round(raw.rowSubtotal)
        : null;
    const mathMismatchReason = computeServerMathMismatch(qty, modal, rowSubtotal, isFree);
    const needsReview = Boolean(
      score < confidenceThreshold ||
      mathMismatchReason !== null ||
      (!isFree && modal === null),
    );

    return {
      rawName: raw.rawName || raw.cleanName,
      cleanName: raw.cleanName || raw.rawName,
      suggestedCategory: raw.suggestedCategory ?? mapProductCategory(raw.cleanName || raw.rawName),
      packagingUnit: raw.packagingUnit ?? null,
      jumlahKemasanDibeli: qty,
      isiPerKemasanPcs: raw.isiPerKemasanPcs ?? null,
      isPackSizeExplicit: Boolean(raw.isPackSizeExplicit),
      ...(raw.extraLoosePcs && raw.extraLoosePcs > 0
        ? { extraLoosePcs: Math.trunc(raw.extraLoosePcs) }
        : {}),
      ...(isFree ? { isFreeBonus: true } : {}),
      modalPerKemasan: modal,
      rowSubtotal,
      confidenceScore: score,
      confidence: raw.confidence,
      needsReview,
      mathMismatchReason,
    };
  });

  const avg =
    items.length > 0
      ? Number((items.reduce((s, item) => s + item.confidenceScore, 0) / items.length).toFixed(3))
      : 0;
  const hasValidNumericLines = items.some(
    (item) => Boolean(item.isFreeBonus) || (item.modalPerKemasan !== null && item.modalPerKemasan > 0),
  );

  return ParsedReceiptDraftSchema.parse({
    extractionSource: "free-tier-fallback",
    provider: payload.provider,
    ...(payload.modelUsed ? { modelUsed: payload.modelUsed } : {}),
    supplierName: payload.supplierName,
    receiptDate: payload.receiptDate,
    grandTotal: payload.grandTotal && payload.grandTotal > 0 ? Math.round(payload.grandTotal) : null,
    ...(payload.discountTotal && payload.discountTotal > 0
      ? { discountTotal: Math.round(payload.discountTotal) }
      : {}),
    ...(payload.extraFeeTotal && payload.extraFeeTotal > 0
      ? { extraFeeTotal: Math.round(payload.extraFeeTotal) }
      : {}),
    averageConfidence: avg,
    hasValidNumericLines,
    fallbackTriggered: true,
    fallbackReason,
    parseNotice:
      payload.provider === "gemini"
        ? "Dibaca ulang dengan cadangan AI gratis agar angka lebih jelas."
        : "Dibaca ulang dengan cadangan Groq gratis agar angka lebih jelas.",
    rawText: null,
    items,
  });
}

function tokenizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function nameSimilarity(a: string, b: string): number {
  const ta = tokenizeName(a);
  const tb = tokenizeName(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const setB = new Set(tb);
  let overlap = 0;
  for (const tok of ta) {
    if (setB.has(tok) || tb.some((x) => x.startsWith(tok) || tok.startsWith(x))) {
      overlap += 1;
    }
  }
  return overlap / Math.max(ta.length, tb.length);
}

function scoreCandidateItem(item: ParsedReceiptItem): number {
  let score = item.confidenceScore;
  const hasValidPrice = Boolean(item.isFreeBonus) || (item.modalPerKemasan !== null && item.modalPerKemasan > 0);
  if (hasValidPrice) score += 0.25;
  if (item.mathMismatchReason === null && hasValidPrice) score += 0.35;
  if (item.needsReview) score -= 0.2;
  if (item.isiPerKemasanPcs && item.isiPerKemasanPcs > 1) score += 0.05;
  return score;
}

export function mergeHybridCandidates(
  ppocrDraft: ParsedReceiptDraft,
  fallbackDraft: ParsedReceiptDraft,
  fallbackReason: string,
): ParsedReceiptDraft {
  const usedFallbackIndices = new Set<number>();
  const mergedItems: ParsedReceiptItem[] = [];
  const sameLength = ppocrDraft.items.length === fallbackDraft.items.length;

  ppocrDraft.items.forEach((ppItem, idx) => {
    let matchedIdx = -1;
    let bestSim = 0;

    if (sameLength && !usedFallbackIndices.has(idx)) {
      const sim = nameSimilarity(ppItem.cleanName, fallbackDraft.items[idx].cleanName);
      if (sim >= 0.35 || ppocrDraft.items.length === 1) {
        matchedIdx = idx;
        bestSim = Math.max(sim, 0.5);
      }
    }

    if (matchedIdx === -1) {
      fallbackDraft.items.forEach((fbItem, fbIdx) => {
        if (usedFallbackIndices.has(fbIdx)) return;
        const sim = nameSimilarity(ppItem.cleanName, fbItem.cleanName);
        if (sim > bestSim && sim >= 0.4) {
          bestSim = sim;
          matchedIdx = fbIdx;
        }
      });
    }

    if (matchedIdx === -1) {
      mergedItems.push(ppItem);
      return;
    }

    usedFallbackIndices.add(matchedIdx);
    const fbItem = fallbackDraft.items[matchedIdx];
    const ppScore = scoreCandidateItem(ppItem);
    const fbScore = scoreCandidateItem(fbItem);

    const winner = fbScore > ppScore ? { ...fbItem } : { ...ppItem };
    const runnerUp = fbScore > ppScore ? ppItem : fbItem;

    if (!winner.packagingUnit && runnerUp.packagingUnit) {
      winner.packagingUnit = runnerUp.packagingUnit;
    }
    if (!winner.isiPerKemasanPcs && runnerUp.isiPerKemasanPcs) {
      winner.isiPerKemasanPcs = runnerUp.isiPerKemasanPcs;
      winner.isPackSizeExplicit = runnerUp.isPackSizeExplicit;
    }
    winner.mathMismatchReason = computeServerMathMismatch(
      winner.jumlahKemasanDibeli,
      winner.modalPerKemasan,
      winner.rowSubtotal,
      Boolean(winner.isFreeBonus),
    );
    winner.needsReview = Boolean(
      winner.needsReview || winner.mathMismatchReason !== null || (!winner.isFreeBonus && winner.modalPerKemasan === null),
    );
    mergedItems.push(winner);
  });

  fallbackDraft.items.forEach((fbItem, fbIdx) => {
    if (!usedFallbackIndices.has(fbIdx)) {
      mergedItems.push(fbItem);
    }
  });

  const avg =
    mergedItems.length > 0
      ? Number(
          (
            mergedItems.reduce((sum, item) => sum + item.confidenceScore, 0) /
            mergedItems.length
          ).toFixed(3),
        )
      : Math.max(ppocrDraft.averageConfidence, fallbackDraft.averageConfidence);

  const hasValidNumericLines = mergedItems.some(
    (item) => Boolean(item.isFreeBonus) || (item.modalPerKemasan !== null && item.modalPerKemasan > 0),
  );

  return ParsedReceiptDraftSchema.parse({
    extractionSource: "hybrid",
    provider: "hybrid",
    modelUsed: fallbackDraft.modelUsed
      ? `ppocrv5+${fallbackDraft.modelUsed}`
      : "ppocrv5+fallback",
    supplierName: fallbackDraft.supplierName ?? ppocrDraft.supplierName,
    receiptDate: fallbackDraft.receiptDate ?? ppocrDraft.receiptDate,
    grandTotal: fallbackDraft.grandTotal ?? ppocrDraft.grandTotal,
    discountTotal: fallbackDraft.discountTotal ?? ppocrDraft.discountTotal,
    extraFeeTotal: fallbackDraft.extraFeeTotal ?? ppocrDraft.extraFeeTotal,
    averageConfidence: avg,
    hasValidNumericLines,
    fallbackTriggered: true,
    fallbackReason,
    parseNotice: "Sebagian baris dicek ulang dengan pembaca cadangan agar lebih akurat.",
    rawText: ppocrDraft.rawText ?? fallbackDraft.rawText ?? null,
    items: mergedItems,
  });
}

function evaluatePpocrFallbackReason(
  ppocrResult: PpocrNormalizedResult,
  ppocrDraft: ParsedReceiptDraft | null,
  confidenceThreshold: number,
): string | null {
  if (!ppocrResult.ok) {
    return ppocrResult.fallbackTriggerReason ?? "PPOCR_FAILED";
  }
  if (ppocrResult.averageConfidence < confidenceThreshold) {
    return "LOW_CONFIDENCE";
  }
  if (!ppocrResult.hasNumericNominal) {
    return "NO_NOMINAL_DETECTED";
  }
  if (!ppocrDraft || ppocrDraft.items.length === 0) {
    return "NO_ITEMS_PARSED";
  }
  const hasMissingPrice = ppocrDraft.items.some(
    (item) => !item.isFreeBonus && (item.modalPerKemasan === null || item.modalPerKemasan <= 0),
  );
  if (hasMissingPrice) {
    return "ITEM_PRICE_MISSING";
  }
  const hasMathMismatch = ppocrDraft.items.some((item) => item.mathMismatchReason !== null);
  if (hasMathMismatch) {
    return "ROW_MATH_MISMATCH";
  }
  return null;
}

export async function runHybridReceiptOcr(
  input: ReceiptOcrRequestInput,
  deps: {
    analyzeFreeTierVision: FreeTierVisionAnalyzer;
  },
): Promise<ParsedReceiptDraft> {
  const ppocrConfig = getPpocrConfig();

  // Text mode goes straight to structured free-tier analyzer (keeps existing text contract intact)
  if (input.mode === "text") {
    const res = await deps.analyzeFreeTierVision(input);
    return normalizeFallbackPayloadToDraft(res, ppocrConfig.confidenceThreshold, "TEXT_MODE");
  }

  let ppocrResult: PpocrNormalizedResult | null = null;
  let ppocrDraft: ParsedReceiptDraft | null = null;
  let fallbackReason = "ENDPOINT_NOT_CONFIGURED";

  if (ppocrConfig.endpointUrl) {
    ppocrResult = await recognizeReceiptWithPpocrV5({
      mimeType: input.mimeType,
      imageBase64: input.imageBase64,
      tiles: input.tiles,
    });

    if (ppocrResult.ok && ppocrResult.lines.length > 0) {
      ppocrDraft = parseOcrLinesToDraft(ppocrResult.lines, {
        extractionSource: "ppocrv5",
        provider: "ppocrv5",
        modelUsed: "PP-OCRv5",
        confidenceThreshold: ppocrConfig.confidenceThreshold,
        fallbackTriggered: false,
      });
    }

    const triggerReason = evaluatePpocrFallbackReason(
      ppocrResult,
      ppocrDraft,
      ppocrConfig.confidenceThreshold,
    );

    if (!triggerReason && ppocrDraft) {
      return ppocrDraft;
    }
    fallbackReason = triggerReason ?? "PPOCR_INCOMPLETE";
  }

  // Selective Free-Tier Fallback Chain: Gemini/Groq -> OCR.space
  let fallbackDraft: ParsedReceiptDraft | null = null;
  let upstreamError: unknown = null;

  try {
    const aiRes = await deps.analyzeFreeTierVision(input);
    if (aiRes.items.length > 0) {
      fallbackDraft = normalizeFallbackPayloadToDraft(
        aiRes,
        ppocrConfig.confidenceThreshold,
        fallbackReason,
      );
    }
  } catch (error) {
    upstreamError = error;
  }

  if (!fallbackDraft) {
    const ocrSpaceRes = await recognizeReceiptWithOcrSpace({
      mimeType: input.mimeType,
      imageBase64: input.imageBase64,
      tiles: input.tiles,
      confidenceThreshold: ppocrConfig.confidenceThreshold,
    });
    if (ocrSpaceRes.ok && ocrSpaceRes.draft && ocrSpaceRes.draft.items.length > 0) {
      fallbackDraft = ParsedReceiptDraftSchema.parse({
        ...ocrSpaceRes.draft,
        fallbackReason,
        parseNotice: "Dibaca lewat OCR cadangan gratis. Periksa baris yang ditandai sebelum simpan.",
      });
    }
  }

  if (fallbackDraft && ppocrDraft && ppocrDraft.items.length > 0) {
    return mergeHybridCandidates(ppocrDraft, fallbackDraft, fallbackReason);
  }

  if (fallbackDraft) {
    return fallbackDraft;
  }

  // Graceful degraded rescue: if fallback failed/exhausted, never crash when PP-OCRv5 still extracted partial lines!
  if (ppocrDraft && (ppocrDraft.items.length > 0 || (ppocrDraft.rawText && ppocrDraft.rawText.trim().length > 0))) {
    return ParsedReceiptDraftSchema.parse({
      ...ppocrDraft,
      extractionSource: "ppocrv5",
      provider: "ppocrv5",
      fallbackTriggered: true,
      fallbackReason,
      parseNotice:
        "Sebagian tulisan struk agak buram dan pembaca cadangan sedang sibuk. Periksa angka yang ditandai sebelum simpan.",
      items: ppocrDraft.items.map((item) => ({
        ...item,
        needsReview: true,
      })),
    });
  }

  if (upstreamError) {
    throw upstreamError;
  }

  return ParsedReceiptDraftSchema.parse({
    extractionSource: "free-tier-fallback",
    provider: "gemini",
    supplierName: null,
    receiptDate: null,
    grandTotal: null,
    averageConfidence: 0,
    hasValidNumericLines: false,
    fallbackTriggered: true,
    fallbackReason,
    parseNotice: "Struk belum terbaca otomatis. Coba foto lebih terang atau isi manual.",
    rawText: ppocrResult?.joinedText || null,
    items: [],
  });
}
