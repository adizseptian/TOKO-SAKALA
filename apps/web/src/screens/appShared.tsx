import { SolarInfoCircleLinear } from '../components/icons/SolarFocusIcons';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import type { ProductCategory } from '@/storage/types';
import type { CorrectionType } from '@/domain/correction-helpers';
import type { HistoryRecordKind } from '@/domain/ledger-void';

export type PrimaryTab = 'beranda' | 'catat' | 'stok' | 'setoran' | 'lainnya';
export type Screen = PrimaryTab | 'biaya' | 'laporan' | 'riwayat' | 'barang' | 'asisten' | 'pengaturan';

export const VALID_SCREENS: ReadonlyArray<Screen> = [
  'beranda', 'catat', 'stok', 'setoran', 'lainnya',
  'biaya', 'laporan', 'riwayat', 'barang', 'asisten', 'pengaturan',
];

export const RIWAYAT_FILTER_ORDER = [
  'semua', 'belanja', 'cek stok', 'biaya', 'jasa', 'rusak', 'setoran', 'prive', 'koreksi',
] as const;

export type RiwayatFilter = (typeof RIWAYAT_FILTER_ORDER)[number];

export const TIMELINE_FILTER_ORDER = [
  'semua', 'belanja', 'cek stok', 'biaya', 'jasa', 'rusak',
] as const;

export interface UnifiedHistoryItem {
  id: string;
  rawId?: string;
  recordType?: HistoryRecordKind;
  correctionTarget?: { type: CorrectionType; targetId: string; title: string };
  cancelEntryAction?: { label: string; onTrigger: () => void };
  isLockedByPeriod?: boolean;
  isSample?: boolean;
  time: string;
  timeMs: number;
  type: 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak' | 'setoran' | 'prive' | 'koreksi';
  typeLabel: string;
  summary: string;
  nominal: number;
  nominalText: string;
  detailTitle: string;
  detailFormula?: string;
  detailRows: Array<{ label: string; value: string; isNegative?: boolean; isHighlight?: boolean }>;
  detailNote?: string;
  forensicFlag?: {
    severity: 'CRITICAL' | 'WARNING' | 'INFO';
    code: string;
    title: string;
    message: string;
    quarantined?: boolean;
  };
}

export interface ProductItem {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  packSize: number;
  costPerPack: number | null;
  sellingPricePerUnit: number;
  icon: string;
  active?: boolean;
  discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  discountPerUnit?: number | null;
  isSample?: boolean;
}

export interface PurchaseCartItem {
  productId: string;
  qty: number;
  unit: 'kemasan' | 'pcs';
  packTypeLabel?: string;
  unitsPerPack?: number;
  totalCost: number;
  sourceMoney: 'SETORAN' | 'PRIBADI';
}

export interface DetailModalState {
  title: string;
  formula: string;
  rows: Array<{ label: string; value: string; isNegative?: boolean; isHighlight?: boolean }>;
  note?: string;
  showItemsLink?: boolean;
  itemsBreakdown?: Array<{ name: string; calculation: string; total: string; productId?: string }>;
  correctionTarget?: { type: CorrectionType; targetId: string; title: string };
  cancelEntryAction?: { label: string; onTrigger: () => void };
  actionLink?: { label: string; onTrigger: () => void };
}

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

export interface ConfirmActionSheetState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
}

export interface SyncStatusState {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface SampleStats {
  count: number;
  products: number;
  transactions: number;
}

export function handleRoleButtonKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
  if (event.target !== event.currentTarget) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  event.currentTarget.click();
}

export function formatRupiahInput(val: string): string {
  const clean = val.replace(/\D/g, '');
  if (!clean) return '';
  return new Intl.NumberFormat('id-ID').format(Number(clean));
}

export function parseRupiahInput(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

export function formatPhysicalBreakdown(units: number, packSize: number, unitLabel: string): string | null {
  if (packSize <= 1 || units <= 0) return null;
  const packName = extractPackUnitLabel(unitLabel);
  const packs = Math.floor(units / packSize);
  const remainder = units % packSize;
  if (packs <= 0) return null;
  if (remainder === 0) return `${packs} ${packName} pas`;
  return `${packs} ${packName} + ${remainder} pcs`;
}

export function InfoButton({
  onClick,
  label = 'Rincian perhitungan',
  size = 15,
}: {
  onClick: () => void;
  label?: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      className="info-btn"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      style={{
        minWidth: '44px',
        minHeight: '44px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: 0,
        margin: 0,
      }}
    >
      <SolarInfoCircleLinear size={size} />
    </button>
  );
}
