export interface PurchasePreviewInput {
  packs: number;
  unitsPerPack: number;
  costPerPack: number;
  sellingPricePerUnit: number;
}

export interface PurchasePreviewOutput {
  totalUnits: number;
  totalCost: number;
  unitCostRounded: number;
  sellingPricePerUnit: number;
  unitPriceDifference: number;
}

/** Shared pure preview function; UI must not reimplement purchase arithmetic. */
export function calculatePurchasePreview(input: PurchasePreviewInput): PurchasePreviewOutput | null {
  const values = [input.packs, input.unitsPerPack, input.costPerPack, input.sellingPricePerUnit];
  if (!values.every(Number.isSafeInteger)) return null;
  if (input.packs < 1 || input.unitsPerPack < 1 || input.costPerPack < 0 || input.sellingPricePerUnit < 0) return null;

  const totalUnits = input.packs * input.unitsPerPack;
  const totalCost = input.packs * input.costPerPack;
  if (!Number.isSafeInteger(totalUnits) || !Number.isSafeInteger(totalCost) || totalUnits < 1) return null;

  const unitCostRounded = Math.floor(totalCost / totalUnits + 0.5);
  return {
    totalUnits,
    totalCost,
    unitCostRounded,
    sellingPricePerUnit: input.sellingPricePerUnit,
    unitPriceDifference: input.sellingPricePerUnit - unitCostRounded
  };
}

export interface CartRetailItemInput {
  totalUnits: number;
  totalCost: number;
  sellingPricePerUnit: number;
}

export interface CartRetailSummaryOutput {
  totalUnits: number;
  totalCost: number;
  totalRetailValue: number;
  estimatedGrossMargin: number;
}

/** Shared pure cart/retail potential helper so UI does not reimplement financial formulas. */
export function calculateCartRetailSummary(items: CartRetailItemInput[]): CartRetailSummaryOutput {
  let totalUnits = 0;
  let totalCost = 0;
  let totalRetailValue = 0;

  for (const item of items) {
    const units = Number.isFinite(item.totalUnits) && item.totalUnits > 0 ? Math.trunc(item.totalUnits) : 0;
    const cost = Number.isFinite(item.totalCost) && item.totalCost > 0 ? Math.trunc(item.totalCost) : 0;
    const price = Number.isFinite(item.sellingPricePerUnit) && item.sellingPricePerUnit > 0
      ? Math.trunc(item.sellingPricePerUnit)
      : 0;
    totalUnits += units;
    totalCost += cost;
    totalRetailValue += units * price;
  }

  return {
    totalUnits,
    totalCost,
    totalRetailValue,
    estimatedGrossMargin: totalRetailValue - totalCost,
  };
}
