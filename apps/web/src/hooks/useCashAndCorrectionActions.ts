import { useMemo, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import type { ApiEvent } from '@/api/client';
import {
  buildImmutableCorrectionSubmission,
  findTargetRecord,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  type CorrectionType,
} from '@/domain/correction-helpers';
import {
  findLatestReversibleZeroStockCheck,
  reconcileZeroStockCheckWithDamage,
  type ReversibleZeroStockCheckInfo,
} from '@/domain/ledger-void';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type {
  ExpenseRecord,
  OtherIncomeRecord,
  OwnerWithdrawalRecord,
  PurchaseRecord,
  StockMovementRecord,
  TokoSakalaPayload,
} from '@/storage';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { parseRupiahInput, type ProductItem } from '@/screens/appShared';

export interface ZeroCheckDamageFixState {
  product: ProductItem;
  info: ReversibleZeroStockCheckInfo;
  qty: number;
  reason: string;
}

export interface DirectCorrectionTargetState {
  type: CorrectionType;
  targetId: string;
  title: string;
}

export interface UseCashAndCorrectionActionsParams {
  docPayload: TokoSakalaPayload;
  ledgerEvents: ApiEvent[];
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  activeStoreSummary: StoreFinancialSummary;
  // Expense form state
  expenseName: string;
  setExpenseName: Dispatch<SetStateAction<string>>;
  expenseAmount: number;
  setExpenseAmount: Dispatch<SetStateAction<number>>;
  expenseAmountStr: string;
  setExpenseAmountStr: Dispatch<SetStateAction<string>>;
  expenseSourceMoney: 'LACI' | 'PRIBADI';
  expenseCategory: 'OPERASIONAL' | 'DISKON';
  expenseDiscountDay:
    | 'Senin'
    | 'Selasa'
    | 'Rabu'
    | 'Kamis'
    | 'Jumat'
    | 'Sabtu'
    | 'Minggu'
    | null;
  setExpenseDiscountDay: Dispatch<
    SetStateAction<
      'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null
    >
  >;
  // Other income form state
  otherIncomeName: string;
  setOtherIncomeName: Dispatch<SetStateAction<string>>;
  otherIncomeNominalStr: string;
  setOtherIncomeNominalStr: Dispatch<SetStateAction<string>>;
  otherIncomeQty: number;
  setOtherIncomeQty: Dispatch<SetStateAction<number>>;
  otherIncomeNotes: string;
  setOtherIncomeNotes: Dispatch<SetStateAction<string>>;
  // Zero check damage fix state
  zeroCheckDamageFix: ZeroCheckDamageFixState | null;
  setZeroCheckDamageFix: Dispatch<SetStateAction<ZeroCheckDamageFixState | null>>;
  // Direct correction state
  directCorrectionTarget: DirectCorrectionTargetState | null;
  setDirectCorrectionTarget: Dispatch<SetStateAction<DirectCorrectionTargetState | null>>;
  directCorrectionValue: string;
  setDirectCorrectionValue: Dispatch<SetStateAction<string>>;
  directCorrectionSecondaryValue: string;
  setDirectCorrectionSecondaryValue: Dispatch<SetStateAction<string>>;
  directCorrectionReason: string;
  setDirectCorrectionReason: Dispatch<SetStateAction<string>>;
  setDirectCorrectionError: Dispatch<SetStateAction<string | null>>;
  onClearDetailModal: () => void;
  // Owner withdrawal modal state
  withdrawAmountStr: string;
  setWithdrawAmountStr: Dispatch<SetStateAction<string>>;
  withdrawNote: string;
  setWithdrawNote: Dispatch<SetStateAction<string>>;
  setShowWithdrawModal: Dispatch<SetStateAction<boolean>>;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  showToast: (msg: string) => void;
}

export function useCashAndCorrectionActions({
  docPayload,
  ledgerEvents,
  catalogList,
  storeSummary,
  activeStoreSummary,
  expenseName,
  setExpenseName,
  expenseAmount,
  setExpenseAmount,
  expenseAmountStr,
  setExpenseAmountStr,
  expenseSourceMoney,
  expenseCategory,
  expenseDiscountDay,
  setExpenseDiscountDay,
  otherIncomeName,
  setOtherIncomeName,
  otherIncomeNominalStr,
  setOtherIncomeNominalStr,
  otherIncomeQty,
  setOtherIncomeQty,
  otherIncomeNotes,
  setOtherIncomeNotes,
  zeroCheckDamageFix,
  setZeroCheckDamageFix,
  directCorrectionTarget,
  setDirectCorrectionTarget,
  directCorrectionValue,
  setDirectCorrectionValue,
  directCorrectionSecondaryValue,
  setDirectCorrectionSecondaryValue,
  directCorrectionReason,
  setDirectCorrectionReason,
  setDirectCorrectionError,
  onClearDetailModal,
  withdrawAmountStr,
  setWithdrawAmountStr,
  withdrawNote,
  setWithdrawNote,
  setShowWithdrawModal,
  executeSaveTransaction,
  showToast,
}: UseCashAndCorrectionActionsParams) {
  const saveExpenseRecord = async (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    expenseCategory?: 'OPERASIONAL' | 'DISKON';
    discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
    occurredAt?: string;
  }): Promise<boolean> => {
    const trimmed = params.description.trim();
    if (!trimmed) {
      showToast('Nama pengeluaran tidak boleh kosong.');
      return false;
    }
    if (params.amount <= 0) {
      showToast('Nominal pengeluaran harus lebih besar dari Rp 0.');
      return false;
    }
    const targetIso = params.occurredAt || new Date().toISOString();
    const expenseDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      targetIso,
      'Biaya operasional'
    );
    if (!expenseDateCheck.ok) {
      showToast(expenseDateCheck.message);
      return false;
    }

    const newExpense: ExpenseRecord = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: targetIso,
      description: trimmed,
      amount: params.amount,
      sourceMoney: params.sourceMoney,
      ...(params.expenseCategory ? { expenseCategory: params.expenseCategory } : {}),
      ...(params.expenseCategory === 'DISKON' ? { discountDay: params.discountDay ?? null } : {}),
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      expenses: [newExpense, ...docPayload.expenses],
    };

    const prefix = params.expenseCategory === 'DISKON' ? 'Diskon' : 'Biaya';
    return executeSaveTransaction(nextPayload, `${prefix}: ${trimmed}`);
  };

  const handleQuickCatatPurchase = async (params: {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    unitsPerPack: number;
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
    occurredAt: string;
    notes: string;
  }): Promise<boolean> => {
    const prod = catalogList.find((p) => p.id === params.productId);
    if (!prod) {
      showToast('Pilih barang terlebih dahulu.');
      return false;
    }
    const purchaseDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      params.occurredAt,
      'Belanja restok'
    );
    if (!purchaseDateCheck.ok) {
      showToast(purchaseDateCheck.message);
      return false;
    }
    const pieces = params.qty * params.unitsPerPack;
    const newMovement: StockMovementRecord = {
      id: `mov-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      type: 'IN_PURCHASE',
      quantity: pieces,
      unit: 'pcs',
      notes:
        params.notes ||
        `Belanja cepat ${params.qty} ${params.unit === 'pcs' ? 'pcs' : extractPackUnitLabel(prod.unit)}`,
    };
    const newPurchase: PurchaseRecord = {
      id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      packs: params.qty,
      unitsPerPack: params.unitsPerPack,
      totalCost: params.totalCost,
      sourceMoney: params.sourceMoney,
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      purchaseRecords: [newPurchase, ...docPayload.purchaseRecords],
      stockMovements: [newMovement, ...docPayload.stockMovements],
    };
    return executeSaveTransaction(nextPayload, `Belanja ${prod.name} (+${pieces} pcs)`);
  };

  const handleQuickCatatDamage = async (params: {
    productId: string;
    quantity: number;
    reason: string;
    occurredAt: string;
  }): Promise<boolean> => {
    const prod = catalogList.find((p) => p.id === params.productId);
    if (!prod) {
      showToast('Pilih barang terlebih dahulu.');
      return false;
    }
    const available = storeSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    if (available <= 0) {
      showToast(`Stok ${prod.name} masih 0 pcs.`);
      return false;
    }
    if (params.quantity > available) {
      showToast(`Jumlah rusak (${params.quantity} pcs) melebihi stok tersedia (${available} pcs).`);
      return false;
    }
    const damageDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      params.occurredAt,
      'Barang rusak'
    );
    if (!damageDateCheck.ok) {
      showToast(damageDateCheck.message);
      return false;
    }
    const newMovement: StockMovementRecord = {
      id: `mov-loss-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      type: 'LOSS_DAMAGE',
      quantity: params.quantity,
      unit: 'pcs',
      notes: `Barang rusak: ${params.reason}`,
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [newMovement, ...(docPayload.stockMovements || [])],
    };
    return executeSaveTransaction(nextPayload, `Barang rusak: ${prod.name} (-${params.quantity} pcs)`);
  };

  const reversibleZeroCheckProductIds = useMemo(() => {
    const set = new Set<string>();
    const zeroCheckProductIds = new Set(
      (docPayload.stockMovements || [])
        .filter((m) => m.type === 'CHECK_ADJUSTMENT' && m.quantity === 0)
        .map((m) => m.productId)
    );
    for (const pid of zeroCheckProductIds) {
      const avail = activeStoreSummary.stockByProduct.get(pid)?.availableUnits ?? 0;
      if (avail !== 0) continue;
      if (findLatestReversibleZeroStockCheck(docPayload, catalogList, pid)) {
        set.add(pid);
      }
    }
    return set;
  }, [docPayload, catalogList, activeStoreSummary]);

  const openZeroCheckDamageFix = (productId: string, preferredMovementId?: string) => {
    const prod = catalogList.find((p) => p.id === productId);
    if (!prod) {
      showToast('Barang tidak ditemukan.');
      return;
    }
    const info = preferredMovementId
      ? (() => {
          const matched = findLatestReversibleZeroStockCheck(
            {
              ...docPayload,
              stockMovements: (docPayload.stockMovements || []).filter(
                (m) =>
                  m.id === preferredMovementId ||
                  m.type !== 'CHECK_ADJUSTMENT' ||
                  m.productId !== productId ||
                  m.quantity !== 0
              ),
            },
            catalogList,
            productId
          );
          return matched ?? findLatestReversibleZeroStockCheck(docPayload, catalogList, productId);
        })()
      : findLatestReversibleZeroStockCheck(docPayload, catalogList, productId);

    if (!info) {
      showToast('Tidak ada cek Habis periode terbuka yang bisa dikoreksi untuk barang ini.');
      return;
    }
    setZeroCheckDamageFix({
      product: prod,
      info,
      qty: Math.min(2, info.availableBeforeCheck),
      reason: 'Hama / Jamur',
    });
  };

  const commitZeroCheckDamageFix = async () => {
    if (!zeroCheckDamageFix) return;
    const { product, info, qty, reason } = zeroCheckDamageFix;
    const result = reconcileZeroStockCheckWithDamage(docPayload, catalogList, {
      productId: product.id,
      stockCheckMovementId: info.movementId,
      damageQty: qty,
      reason,
    });
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    const fmt = new Intl.NumberFormat('id-ID');
    const summaryText =
      result.salesReductionAmount > 0
        ? `Terkoreksi · ${product.name}: ${result.damageQty} pcs rusak, terjual ${result.previousSoldUnits}→${result.nextSoldUnits} pcs (−Rp ${fmt.format(result.salesReductionAmount)})`
        : `Terkoreksi · ${product.name}: ${result.damageQty} pcs rusak, terjual ${result.previousSoldUnits}→${result.nextSoldUnits} pcs`;
    const ok = await executeSaveTransaction(result.nextPayload, summaryText);
    if (ok) {
      setZeroCheckDamageFix(null);
    }
  };

  const handleQuickCatatOwnerWithdrawal = async (params: {
    amount: number;
    notes: string;
    occurredAt: string;
  }): Promise<boolean> => {
    if (params.amount <= 0) {
      showToast('Nominal pengambilan harus lebih besar dari Rp 0.');
      return false;
    }
    const wdDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      params.occurredAt,
      'Pengambilan pemilik'
    );
    if (!wdDateCheck.ok) {
      showToast(wdDateCheck.message);
      return false;
    }
    const newWd: OwnerWithdrawalRecord = {
      id: `wd-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      amount: params.amount,
      notes: params.notes || 'Pengambilan pemilik',
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      ownerWithdrawals: [newWd, ...(docPayload.ownerWithdrawals || [])],
    };
    return executeSaveTransaction(
      nextPayload,
      `Ambil Prive: Rp ${new Intl.NumberFormat('id-ID').format(params.amount)}`
    );
  };

  const handleSaveExpense = async () => {
    const nominal = parseRupiahInput(expenseAmountStr) || expenseAmount;
    const ok = await saveExpenseRecord({
      description: expenseName,
      amount: nominal,
      sourceMoney: expenseSourceMoney,
      expenseCategory,
      discountDay: expenseCategory === 'DISKON' ? expenseDiscountDay : null,
    });
    if (ok) {
      setExpenseName('');
      setExpenseAmount(0);
      setExpenseAmountStr('');
      setExpenseDiscountDay(null);
    }
  };

  const saveOtherIncomeRecord = async (params: {
    name: string;
    nominal: number;
    quantity: number;
    notes?: string;
    occurredAt?: string;
  }): Promise<boolean> => {
    const trimmed = params.name.trim();
    if (!trimmed) {
      showToast('Nama pemasukan tidak boleh kosong.');
      return false;
    }
    if (params.nominal <= 0) {
      showToast('Nominal per kali harus lebih besar dari Rp 0.');
      return false;
    }
    const targetIso = params.occurredAt || new Date().toISOString();
    const incDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      targetIso,
      'Pemasukan lain'
    );
    if (!incDateCheck.ok) {
      showToast(incDateCheck.message);
      return false;
    }
    const qty = Math.max(1, params.quantity);
    const totalAmount = params.nominal * qty;

    const newRecord: OtherIncomeRecord = {
      id: `inc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: targetIso,
      name: trimmed,
      nominal: params.nominal,
      quantity: qty,
      totalAmount,
      notes: params.notes?.trim() || undefined,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      otherIncomes: [newRecord, ...(docPayload.otherIncomes || [])],
    };

    return executeSaveTransaction(
      nextPayload,
      `Pemasukan lain: ${trimmed} (${qty}x = Rp ${new Intl.NumberFormat('id-ID').format(totalAmount)})`
    );
  };

  const handleSaveOtherIncome = async () => {
    const ok = await saveOtherIncomeRecord({
      name: otherIncomeName,
      nominal: parseRupiahInput(otherIncomeNominalStr),
      quantity: otherIncomeQty,
      notes: otherIncomeNotes,
    });
    if (ok) {
      setOtherIncomeName('');
      setOtherIncomeNominalStr('');
      setOtherIncomeQty(1);
      setOtherIncomeNotes('');
    }
  };

  const openDirectCorrection = (target: DirectCorrectionTargetState) => {
    const record = findTargetRecord(docPayload, target.type, target.targetId);
    const isPurchase = target.type === 'PURCHASE';
    const fieldName = getCorrectionFieldName(target.type, isPurchase ? 'packs' : 'totalCost');
    const current = record?.[fieldName];
    const secondary = isPurchase ? record?.totalCost : undefined;
    onClearDetailModal();
    setDirectCorrectionTarget(target);
    setDirectCorrectionValue(current === undefined || current === null ? '' : String(current));
    setDirectCorrectionSecondaryValue(
      secondary === undefined || secondary === null ? '' : String(secondary)
    );
    setDirectCorrectionReason('');
    setDirectCorrectionError(null);
  };

  const handleSaveDirectCorrection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!directCorrectionTarget) return;
    setDirectCorrectionError(null);

    const isPurchase = directCorrectionTarget.type === 'PURCHASE';
    const result = buildImmutableCorrectionSubmission({
      payload: docPayload,
      ledgerEvents,
      catalog: catalogList,
      correctionType: directCorrectionTarget.type,
      targetId: directCorrectionTarget.targetId,
      rawNewValue: directCorrectionValue,
      reason: directCorrectionReason,
      ...(isPurchase
        ? {
            purchaseField: 'packs' as const,
            rawSecondaryValue: directCorrectionSecondaryValue,
          }
        : {}),
    });

    if (!result.ok) {
      setDirectCorrectionError(result.error);
      return;
    }

    const saved = await executeSaveTransaction(
      result.nextPayload,
      `Koreksi ${getCorrectionTypeLabel(directCorrectionTarget.type)}`
    );
    if (saved) {
      setDirectCorrectionTarget(null);
      setDirectCorrectionValue('');
      setDirectCorrectionSecondaryValue('');
      setDirectCorrectionReason('');
      setDirectCorrectionError(null);
    } else {
      setDirectCorrectionError('Koreksi belum tersimpan. Periksa koneksi lalu coba lagi.');
    }
  };

  const handleSaveWithdrawal = async () => {
    const nominal = parseRupiahInput(withdrawAmountStr);
    if (nominal <= 0) {
      showToast('Nominal pengambilan harus lebih besar dari Rp 0.');
      return;
    }

    const nowIso = new Date().toISOString();
    const wdDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      nowIso,
      'Pengambilan pemilik'
    );
    if (!wdDateCheck.ok) {
      showToast(wdDateCheck.message);
      return;
    }

    const newWd: OwnerWithdrawalRecord = {
      id: `wd-${Date.now()}`,
      occurredAt: nowIso,
      amount: nominal,
      notes: withdrawNote.trim() || 'Pengambilan pemilik',
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      ownerWithdrawals: [newWd, ...(docPayload.ownerWithdrawals || [])],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      `Ambil Uang Pribadi: Rp ${new Intl.NumberFormat('id-ID').format(nominal)}`
    );
    if (ok) {
      setShowWithdrawModal(false);
      setWithdrawAmountStr('');
      setWithdrawNote('');
    }
  };

  return {
    saveExpenseRecord,
    handleQuickCatatPurchase,
    handleQuickCatatDamage,
    reversibleZeroCheckProductIds,
    openZeroCheckDamageFix,
    commitZeroCheckDamageFix,
    handleQuickCatatOwnerWithdrawal,
    handleSaveExpense,
    saveOtherIncomeRecord,
    handleSaveOtherIncome,
    openDirectCorrection,
    handleSaveDirectCorrection,
    handleSaveWithdrawal,
  };
}
