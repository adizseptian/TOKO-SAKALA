import type { AppEvent, Product } from "@/domain/event";

export interface AmountRange {
  min: number;
  max: number;
}

export interface ProductCalculation {
  productId: string;
  name: string;
  availableUnits: number;
  knownCostUnits: number;
  unknownCostUnits: number;
  knownInventoryValue: number;
  lastObservedUnits: number | null;
  unitsSold: number;
  totalStockUnits: number;
  totalStockRetailPotential: number;
  salesRevenue: AmountRange;
  costOfSoldKnown: number;
  damageLossKnown: number;
  damageUnits: number;
  damageLossRetail: number;
  usedLossKnown: number;
  unknownLossKnown: number;
  certainty: "PASTI" | "PERLU_DIPERIKSA" | "BELUM_DIKETAHUI";
  notes: string[];
  latestUnitCost?: number | null;
}

export interface DepositCheck {
  eventId: string;
  actualAmount: number;
  expectedBeforeDeposit: AmountRange;
  difference: AmountRange;
  certainty: "PASTI" | "PERLU_DIPERIKSA" | "BELUM_DIKETAHUI";
}

export interface EngineOutput {
  products: ProductCalculation[];
  totals: {
    unitsSold: number;
    totalStockUnits: number;
    totalStockRetailPotential: number;
    salesRevenue: AmountRange;
    costOfGoodsSoldKnown: number;
    otherIncome: number;
    expenses: number;
    damageLossKnown: number;
    damageUnits: number;
    damageLossRetail: number;
    usedLossKnown: number;
    unknownLossKnown: number;
    profit: AmountRange | null;
    certainty: "PASTI" | "PERLU_DIPERIKSA" | "BELUM_DIKETAHUI";
    depositCertainty: "PASTI" | "PERLU_DIPERIKSA" | "BELUM_DIKETAHUI";
    storeCashAfterDeposits: AmountRange;
    totalDeposits: number;
  };
  depositChecks: DepositCheck[];
  issues: { code: string; message: string; productId?: string; eventId?: string }[];
}

export interface InitialProductPool {
  productId: string;
  knownUnits: number;
  knownValue: number;
  unknownUnits: number;
  lastObservedUnits?: number | null;
}

export interface EngineInput {
  products: Product[];
  events: AppEvent[];
  asOf: string;
  initialPools?: InitialProductPool[];
}

