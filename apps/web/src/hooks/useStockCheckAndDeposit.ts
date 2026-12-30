import type { Dispatch, SetStateAction } from 'react';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import { buildDepositCycles, buildReceiptDataForDepositCycle } from '@/domain/deposit-cycles';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import {
  getProductAverageUnitCost,
  runStoreFinancialEngine,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import type { DepositRecord, TokoSakalaPayload } from '@/storage';
import type { ProductItem, Screen } from '@/screens/appShared';

export interface SaveResultModalState {
  isOpen: boolean;
  title: string;
  itemsChecked?: number;
  unitsSold?: number;
  salesRevenue?: number;
  cogsKnown?: number;
  grossProfit?: number | null;
  certainty?: 'PASTI' | 'PERLU_DIPERIKSA' | 'BELUM_DIKETAHUI';
  notes?: string;
}

export interface UseStockCheckAndDepositParams {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  stockCounts: Record<string, number | null>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  checkedTodayIds: Set<string>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  hasRecordedStock: (productId: string) => boolean;
  setSaveResultModal: Dispatch<SetStateAction<SaveResultModalState | null>>;
  receivedAmountInput: number | null;
  setReceivedAmountInput: Dispatch<SetStateAction<number | null>>;
  receivedAmount: number;
  selectedDateTab: 'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL';
  depositDateIso: string;
  setDepositDateIso: Dispatch<SetStateAction<string>>;
  depositDate: string;
  depositNote: string;
  setDepositNote: Dispatch<SetStateAction<string>>;
  setShowDepositNoteInput: Dispatch<SetStateAction<boolean>>;
  setActiveReceiptData: Dispatch<SetStateAction<DepositReceiptData | null>>;
  setShowReceiptSheet: Dispatch<SetStateAction<boolean>>;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  navigateToScreen: (nextScreen: Screen, options?: { replace?: boolean }) => void;
  showToast: (msg: string) => void;
}

export function useStockCheckAndDeposit({
  docPayload,
  catalogList,
  storeSummary,
  stockCounts,
  setStockCounts,
  checkedTodayIds,
  setCheckedTodayIds,
  hasRecordedStock,
  setSaveResultModal,
  receivedAmountInput,
  setReceivedAmountInput,
  receivedAmount,
  selectedDateTab,
  depositDateIso,
  setDepositDateIso,
  depositDate,
  depositNote,
  setDepositNote,
  setShowDepositNoteInput,
  setActiveReceiptData,
  setShowReceiptSheet,
  executeSaveTransaction,
  navigateToScreen,
  showToast,
}: UseStockCheckAndDepositParams) {
  const commitStockCheckEntries = async (
    entries: Array<[string, number | null]>,
    options?: { singleItemToast?: boolean }
  ) => {
    const nowIso = new Date().toISOString();
    if (entries.length === 0) {
      showToast('Belum ada item sisa fisik yang diisi untuk disimpan.');
      return;
    }
    const checkDateGuard = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      nowIso,
      'Cek sisa stok'
    );
    if (!checkDateGuard.ok) {
      showToast(checkDateGuard.message);
      return;
    }

    const newMovements: typeof docPayload.stockMovements = [];
    const newSales: typeof docPayload.salesRecords = [];
    let totalPcsSold = 0;
    let totalSalesRevenue = 0;
    let totalCogs = 0;
    let itemsCounted = 0;
    let openingStockCount = 0;
    let lastSingleSummary: {
      name: string;
      sold: number;
      revenue: number;
      price: number;
      physical: number;
      isInitial: boolean;
    } | null = null;

    for (const [pId, count] of entries) {
      if (count === null || count === undefined) continue;
      const prod = catalogList.find((c) => c.id === pId);
      if (!prod) continue;
      itemsCounted++;
      const currentAvailable = storeSummary.stockByProduct.get(pId)?.availableUnits ?? 0;
      const physicalCount = Number(count);
      if (!Number.isSafeInteger(physicalCount) || physicalCount < 0) {
        showToast(`Jumlah sisa fisik ${prod.name} harus berupa bilangan bulat non-negatif.`);
        return;
      }
      const isInitial = !hasRecordedStock(pId);

      if (isInitial) {
        openingStockCount++;
      }

      newMovements.push({
        id: `mov-stock-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        occurredAt: nowIso,
        productId: pId,
        type: 'CHECK_ADJUSTMENT' as const,
        quantity: physicalCount,
        unit: 'pcs',
        notes: isInitial
          ? `Stok awal fisik: ${physicalCount} pcs`
          : `Cek fisik sisa stok: ${physicalCount} pcs (catatan: ${currentAvailable} pcs)`,
      });

      let soldUnitsForItem = 0;
      let salesValueForItem = 0;

      // Penjualan HANYA dihitung jika barang BUKAN stok awal dan physicalCount < currentAvailable
      if (!isInitial && physicalCount < currentAvailable) {
        soldUnitsForItem = currentAvailable - physicalCount;
        salesValueForItem = soldUnitsForItem * prod.sellingPricePerUnit;
        const latestUnitCost = getProductAverageUnitCost(pId, docPayload, catalogList);

        totalPcsSold += soldUnitsForItem;
        totalSalesRevenue += salesValueForItem;
        if (latestUnitCost !== null) {
          totalCogs += soldUnitsForItem * latestUnitCost;
        }

        newSales.push({
          id: `sale-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: nowIso,
          productId: pId,
          soldUnits: soldUnitsForItem,
          unitSellingPrice: prod.sellingPricePerUnit,
          totalSalesValue: salesValueForItem,
          isCalculatedFromStockCheck: true,
        });
      }

      lastSingleSummary = {
        name: prod.name,
        sold: soldUnitsForItem,
        revenue: salesValueForItem,
        price: prod.sellingPricePerUnit,
        physical: physicalCount,
        isInitial,
      };
    }

    if (itemsCounted === 0) {
      showToast('Belum ada item sisa fisik yang diisi untuk disimpan.');
      return;
    }

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [...newMovements, ...docPayload.stockMovements],
      salesRecords: [...newSales, ...docPayload.salesRecords],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      itemsCounted === 1 && lastSingleSummary
        ? lastSingleSummary.sold > 0
          ? lastSingleSummary.price > 0
            ? `Tersimpan · ${lastSingleSummary.name} terjual ${lastSingleSummary.sold} pcs (+Rp ${new Intl.NumberFormat('id-ID').format(lastSingleSummary.revenue)})`
            : `Tersimpan · ${lastSingleSummary.name} terjual ${lastSingleSummary.sold} pcs (isi harga jual agar nominal Rp muncul)`
          : lastSingleSummary.isInitial
          ? `Tersimpan · Stok awal ${lastSingleSummary.name}: ${lastSingleSummary.physical} pcs`
          : `Tersimpan · ${lastSingleSummary.name} pas (${lastSingleSummary.physical} pcs)`
        : `Pemeriksaan sisa stok (${itemsCounted} barang)`
    );

    if (ok) {
      const savedIds = new Set(entries.map(([pId]) => pId));

      // Bersihkan draft yang sudah tersimpan agar tidak memunculkan tombol simpan ganda
      setStockCounts((prev) => {
        const next = { ...prev };
        savedIds.forEach((pId) => {
          delete next[pId];
        });
        return next;
      });

      const newlyChecked = new Set(checkedTodayIds);
      savedIds.forEach((pId) => newlyChecked.add(pId));
      setCheckedTodayIds(newlyChecked);

      if (!options?.singleItemToast && itemsCounted > 1) {
        let notes = '';
        if (openingStockCount > 0) {
          notes = `${openingStockCount} barang disimpan sebagai stok awal. Penjualan mulai dihitung pada cek berikutnya.${totalPcsSold > 0 ? ` ${totalPcsSold} pcs terjual dari barang lain.` : ''}`;
        } else if (totalPcsSold > 0) {
          notes = `${totalPcsSold} pcs terjual dihitung otomatis dari selisih catatan dan fisik.`;
        } else {
          notes = 'Sisa fisik sesuai atau lebih besar dari catatan. Tidak ada penjualan yang dihitung.';
        }

        const freshSummary = runStoreFinancialEngine(nextPayload, catalogList);
        setSaveResultModal({
          isOpen: true,
          title: 'Hasil Cek Sisa Stok Disimpan',
          itemsChecked: itemsCounted,
          unitsSold: totalPcsSold,
          salesRevenue: totalSalesRevenue,
          cogsKnown: totalCogs,
          grossProfit: totalSalesRevenue - totalCogs,
          certainty: freshSummary.certainty,
          notes,
        });
      }

      if (typeof window !== 'undefined') {
        window.history.replaceState(
          { screen: 'stok', committed: 'stock_check' },
          '',
          window.location.pathname + window.location.search
        );
      }
    }
  };

  const handleSaveStockCheck = async () => {
    const entries = Object.entries(stockCounts).filter(
      ([_, count]) => count !== null && count !== undefined
    );
    await commitStockCheckEntries(entries, { singleItemToast: entries.length === 1 });
  };

  const handleSaveSingleStockCheck = async (productId: string) => {
    const count = stockCounts[productId];
    if (count === null || count === undefined) return;
    await commitStockCheckEntries([[productId, count]], { singleItemToast: true });
  };

  const handleSaveDeposit = async () => {
    const isCashCounted = receivedAmountInput !== null;
    if (!isCashCounted) {
      showToast('Harap isi nominal uang fisik terlebih dahulu.');
      return;
    }

    const actualReceived = receivedAmount;
    const expected = storeSummary.expectedDeposit;
    const discrepancy = actualReceived - expected;
    const freshNowIso = new Date().toISOString();
    const occurredAt =
      selectedDateTab === 'HARI_INI' ? freshNowIso : depositDateIso || freshNowIso;
    const depositDateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      occurredAt,
      'Setoran mitra'
    );
    if (!depositDateCheck.ok) {
      showToast(depositDateCheck.message);
      return;
    }
    const depositItem: DepositRecord = {
      id: `dep-${Date.now()}`,
      occurredAt,
      expectedAmount: expected,
      receivedAmount: actualReceived,
      discrepancy,
      notes: depositNote.trim() ? `${depositDate} - ${depositNote.trim()}` : depositDate,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      deposits: [depositItem, ...docPayload.deposits],
    };

    const ok = await executeSaveTransaction(nextPayload, 'Setoran mitra');
    if (ok) {
      const updatedCycles = buildDepositCycles(nextPayload, catalogList, occurredAt);
      const savedCycle = updatedCycles.find((c) => c.depositId === depositItem.id);
      const depositNumber = savedCycle?.cycleNumber ?? (docPayload.deposits?.length || 0) + 1;
      setActiveReceiptData(
        savedCycle
          ? buildReceiptDataForDepositCycle(savedCycle)
          : {
              depositNumber,
              occurredAt: depositItem.occurredAt,
              expectedAmount: expected,
              receivedAmount: actualReceived,
              discrepancy,
              totalCycleRetailPotential: storeSummary.totalStockRetailPotential,
              grossSalesAfterDiscount: storeSummary.untungKotor.min,
              otherIncomeTotal: storeSummary.otherIncomeTotal,
              expensesLaci: storeSummary.expensesLaci,
              expensesOperational: storeSummary.expensesOperational,
              discountManual: storeSummary.discountTotal.max,
              sisaBarangRetail: storeSummary.sisaBarangRetail,
              omzetBersih: storeSummary.omzetBersih.min,
              saldoAkhirToko: storeSummary.saldoAkhirToko,
              notes: depositItem.notes,
            }
      );
      setShowReceiptSheet(true);
      setDepositNote('');
      setShowDepositNoteInput(false);
      setReceivedAmountInput(null);
      if (selectedDateTab === 'HARI_INI') {
        setDepositDateIso(new Date().toISOString());
      }
      navigateToScreen('beranda', { replace: true });
    }
  };

  return {
    handleSaveStockCheck,
    handleSaveSingleStockCheck,
    handleSaveDeposit,
  };
}
