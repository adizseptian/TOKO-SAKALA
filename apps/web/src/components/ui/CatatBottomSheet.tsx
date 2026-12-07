import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronRight,
  Plus,
  Receipt,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import type { CatalogProduct } from '@/engine/v1/engineBridge';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { CategorySemanticIcon, ProductSemanticIcon } from './animated-icons';

export type CatatSheetMode = 'BELANJA' | 'BIAYA' | 'RUSAK' | 'PRIVE';

export interface CatatBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: CatatSheetMode;
  catalog: CatalogProduct[];
  canMutate: boolean;
  isSyncing: boolean;
  onSaveQuickPurchase: (params: {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    unitsPerPack: number;
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
    occurredAt: string;
    notes: string;
  }) => Promise<boolean>;
  onSaveExpense: (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    occurredAt?: string;
  }) => Promise<boolean>;
  onSaveDamage: (params: {
    productId: string;
    quantity: number;
    reason: string;
    occurredAt: string;
  }) => Promise<boolean>;
  onSaveOwnerWithdrawal: (params: {
    amount: number;
    notes: string;
    occurredAt: string;
  }) => Promise<boolean>;
  onOpenFullShoppingCart: () => void;
  onOpenAddProduct: () => void;
}

const EXPENSE_PRESETS = [
  'Kantong Plastik',
  'Listrik / Token',
  'Gas Elpiji',
  'Es Batu',
  'Bensin Kurir',
  'Kebersihan',
  'Air Galon',
  'Lainnya',
];

const DAMAGE_REASONS = ['Kedaluwarsa', 'Kemasan Pecah', 'Hama / Jamur', 'Hilang'];
const PRIVE_PRESETS = [50_000, 100_000, 200_000, 500_000];

const fmtId = (n: number) => new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)));

export function CatatBottomSheet({
  open,
  onOpenChange,
  initialMode = 'BELANJA',
  catalog,
  canMutate,
  isSyncing,
  onSaveQuickPurchase,
  onSaveExpense,
  onSaveDamage,
  onSaveOwnerWithdrawal,
  onOpenFullShoppingCart,
  onOpenAddProduct,
}: CatatBottomSheetProps) {
  const [mode, setMode] = useState<CatatSheetMode>(initialMode);
  const [amountStr, setAmountStr] = useState('');
  const [dateKey, setDateKey] = useState(() => toLocalDateKey());
  const [notes, setNotes] = useState('');

  // Belanja & Rusak product choice
  const frequentProducts = useMemo(() => catalog.slice(0, 8), [catalog]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [purchaseUnit, setPurchaseUnit] = useState<'kemasan' | 'pcs'>('kemasan');
  const [purchaseSource, setPurchaseSource] = useState<'SETORAN' | 'PRIBADI'>('SETORAN');

  // Biaya state
  const [expenseTitle, setExpenseTitle] = useState('Kantong Plastik');
  const [expenseSource, setExpenseSource] = useState<'LACI' | 'PRIBADI'>('LACI');

  // Rusak state
  const [damageQty, setDamageQty] = useState(1);
  const [damageReason, setDamageReason] = useState('Kedaluwarsa');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setAmountStr('');
      setNotes('');
      setDateKey(toLocalDateKey());
      setPurchaseQty(1);
      setDamageQty(1);
      if (catalog.length > 0 && (!selectedProductId || !catalog.some((c) => c.id === selectedProductId))) {
        setSelectedProductId(catalog[0].id);
      }
    }
  }, [open, initialMode, catalog, selectedProductId]);

  const selectedProduct = useMemo(
    () => catalog.find((c) => c.id === selectedProductId) ?? catalog[0] ?? null,
    [catalog, selectedProductId]
  );

  const numericAmount = Number(amountStr.replace(/\D/g, '')) || 0;

  const handleMultiplyThousand = () => {
    if (numericAmount === 0) {
      setAmountStr('1000');
    } else if (numericAmount < 1_000_000_000) {
      setAmountStr(String(numericAmount * 1000));
    }
  };

  const buildOccurredAt = () => {
    const todayKey = toLocalDateKey();
    if (dateKey === todayKey) return new Date().toISOString();
    return new Date(`${dateKey}T12:00:00`).toISOString();
  };

  const canSubmit = useMemo(() => {
    if (!canMutate || isSyncing) return false;
    if (mode === 'BELANJA') return Boolean(selectedProduct) && numericAmount > 0 && purchaseQty >= 1;
    if (mode === 'BIAYA') return Boolean(expenseTitle.trim()) && numericAmount > 0;
    if (mode === 'RUSAK') return Boolean(selectedProduct) && damageQty >= 1;
    return numericAmount > 0;
  }, [canMutate, isSyncing, mode, selectedProduct, numericAmount, purchaseQty, expenseTitle, damageQty]);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const occurredAt = buildOccurredAt();
    let ok = false;

    if (mode === 'BELANJA' && selectedProduct) {
      ok = await onSaveQuickPurchase({
        productId: selectedProduct.id,
        qty: purchaseQty,
        unit: purchaseUnit,
        unitsPerPack: purchaseUnit === 'pcs' ? 1 : Math.max(1, selectedProduct.packSize || 1),
        totalCost: numericAmount,
        sourceMoney: purchaseSource,
        occurredAt,
        notes: notes.trim(),
      });
    } else if (mode === 'BIAYA') {
      ok = await onSaveExpense({
        description: expenseTitle.trim() || 'Biaya Toko',
        amount: numericAmount,
        sourceMoney: expenseSource,
        occurredAt,
      });
    } else if (mode === 'RUSAK' && selectedProduct) {
      ok = await onSaveDamage({
        productId: selectedProduct.id,
        quantity: damageQty,
        reason: notes.trim() ? `${damageReason} · ${notes.trim()}` : damageReason,
        occurredAt,
      });
    } else if (mode === 'PRIVE') {
      ok = await onSaveOwnerWithdrawal({
        amount: numericAmount,
        notes: notes.trim() || 'Pengambilan uang pemilik',
        occurredAt,
      });
    }

    if (ok) {
      onOpenChange(false);
    }
  };

  const tabs: Array<{ id: CatatSheetMode; label: string; Icon: typeof ShoppingBag }> = [
    { id: 'BELANJA', label: 'Belanja', Icon: ShoppingBag },
    { id: 'BIAYA', label: 'Biaya Toko', Icon: Receipt },
    { id: 'RUSAK', label: 'Rusak', Icon: AlertCircle },
    { id: 'PRIVE', label: 'Prive', Icon: Wallet },
  ];

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Catat transaksi"
      description="Catat belanja restok, biaya toko, barang rusak, atau pengambilan pemilik."
      snapPoints={[0.92, 1]}
    >
      <div className="catat-sheet-stack">
        {/* 4 Segmented Mode Tabs */}
        <div className="catat-mode-tabs" role="tablist" aria-label="Jenis pencatatan transaksi">
          {tabs.map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`catat-mode-tab ${active ? 'active' : ''}`}
                onClick={() => setMode(id)}
              >
                <Icon size={15} strokeWidth={2.1} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Giant Nominal Input Card (Belanja, Biaya, Prive) */}
        {mode !== 'RUSAK' ? (
          <div className="catat-nominal-card">
            <div className="catat-nominal-input-row">
              <span className="catat-nominal-rp">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Nominal transaksi"
                className="catat-nominal-input tabular-nums"
                placeholder="0"
                value={numericAmount > 0 ? fmtId(numericAmount) : ''}
                onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <button
              type="button"
              className="catat-thousand-pill"
              onClick={handleMultiplyThousand}
              aria-label="Tambah tiga nol ribuan"
            >
              000
            </button>
          </div>
        ) : (
          /* Barang Rusak Qty Stepper Card */
          <div className="catat-nominal-card">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>Jumlah Barang Rusak</span>
              <strong className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, color: 'var(--ink)' }}>
                {damageQty} pcs
              </strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="catat-qty-circle-btn"
                aria-label="Kurangi jumlah rusak"
                onClick={() => setDamageQty((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <button
                type="button"
                className="catat-qty-circle-btn"
                aria-label="Tambah jumlah rusak"
                onClick={() => setDamageQty((q) => q + 1)}
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* BELANJA / RUSAK: 4x2 Frequent Grid */}
        {(mode === 'BELANJA' || mode === 'RUSAK') && (
          <>
            <div className="catat-section-head">
              <span className="catat-section-kicker">SERING DIPAKAI</span>
              <button
                type="button"
                className="catat-inline-link"
                onClick={() => {
                  onOpenChange(false);
                  onOpenAddProduct();
                }}
              >
                <Plus size={14} />
                <span>Produk Baru</span>
              </button>
            </div>

            {frequentProducts.length > 0 ? (
              <div className="catat-quick-grid">
                {frequentProducts.map((prod) => {
                  const isSel = selectedProduct?.id === prod.id;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      className={`catat-quick-tile ${isSel ? 'active' : ''}`}
                      aria-pressed={isSel}
                      onClick={() => setSelectedProductId(prod.id)}
                    >
                      <span className="catat-quick-tile-icon">
                        <ProductSemanticIcon name={prod.name} category={prod.category} size={20} />
                      </span>
                      <span className="catat-quick-tile-name">{prod.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="catat-empty-catalog-box">
                <span>Belum ada barang di katalog.</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenAddProduct();
                  }}
                >
                  + Tambah Produk Pertama
                </button>
              </div>
            )}

            {/* Full-width Semua Kategori / Mode Keranjang Pill */}
            <button
              type="button"
              className="catat-all-categories-pill"
              onClick={() => {
                onOpenChange(false);
                onOpenFullShoppingCart();
              }}
            >
              <span className="catat-all-cat-left">
                <span className="catat-all-cat-icon">
                  <CategorySemanticIcon category="Semua" size={17} />
                </span>
                <span>{mode === 'BELANJA' ? 'Semua kategori & keranjang banyak' : 'Semua barang di katalog'}</span>
              </span>
              <span className="catat-all-cat-right">
                <span className="catat-count-badge tabular-nums">{catalog.length}</span>
                <ChevronRight size={16} />
              </span>
            </button>

            {mode === 'BELANJA' && selectedProduct && (
              <div className="catat-detail-strip">
                <div className="catat-detail-row">
                  <div className="catat-stepper-inline">
                    <button
                      type="button"
                      className="catat-mini-step"
                      aria-label="Kurangi jumlah beli"
                      onClick={() => setPurchaseQty((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <span className="tabular-nums catat-mini-val">{purchaseQty}</span>
                    <button
                      type="button"
                      className="catat-mini-step"
                      aria-label="Tambah jumlah beli"
                      onClick={() => setPurchaseQty((q) => q + 1)}
                    >
                      +
                    </button>
                  </div>

                  <div className="catat-chip-pair">
                    <button
                      type="button"
                      className={`catat-pill-chip ${purchaseUnit === 'kemasan' ? 'active' : ''}`}
                      aria-pressed={purchaseUnit === 'kemasan'}
                      onClick={() => setPurchaseUnit('kemasan')}
                    >
                      {extractPackUnitLabel(selectedProduct.unit)} ({selectedProduct.packSize})
                    </button>
                    <button
                      type="button"
                      className={`catat-pill-chip ${purchaseUnit === 'pcs' ? 'active' : ''}`}
                      aria-pressed={purchaseUnit === 'pcs'}
                      onClick={() => setPurchaseUnit('pcs')}
                    >
                      Pcs
                    </button>
                  </div>
                </div>

                <div className="catat-chip-pair" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${purchaseSource === 'SETORAN' ? 'active' : ''}`}
                    aria-pressed={purchaseSource === 'SETORAN'}
                    onClick={() => setPurchaseSource('SETORAN')}
                  >
                    Uang Toko
                  </button>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${purchaseSource === 'PRIBADI' ? 'active' : ''}`}
                    aria-pressed={purchaseSource === 'PRIBADI'}
                    onClick={() => setPurchaseSource('PRIBADI')}
                  >
                    Uang Pribadi
                  </button>
                </div>
              </div>
            )}

            {mode === 'RUSAK' && (
              <div className="catat-chip-pair" style={{ flexWrap: 'wrap' }}>
                {DAMAGE_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`catat-pill-chip ${damageReason === r ? 'active' : ''}`}
                    aria-pressed={damageReason === r}
                    onClick={() => setDamageReason(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* BIAYA: 4x2 Quick Presets & Source */}
        {mode === 'BIAYA' && (
          <>
            <div className="catat-section-head">
              <span className="catat-section-kicker">KEPERLUAN BIAYA</span>
            </div>
            <div className="catat-quick-grid">
              {EXPENSE_PRESETS.map((preset) => {
                const isSel = expenseTitle === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    className={`catat-quick-tile ${isSel ? 'active' : ''}`}
                    aria-pressed={isSel}
                    onClick={() => setExpenseTitle(preset)}
                  >
                    <span className="catat-quick-tile-icon">
                      <Receipt size={18} />
                    </span>
                    <span className="catat-quick-tile-name">{preset}</span>
                  </button>
                );
              })}
            </div>
            <div className="catat-chip-pair" style={{ width: '100%' }}>
              <button
                type="button"
                className={`catat-pill-chip flex-1 ${expenseSource === 'LACI' ? 'active' : ''}`}
                aria-pressed={expenseSource === 'LACI'}
                onClick={() => setExpenseSource('LACI')}
              >
                Laci Kasir (Potong Setoran)
              </button>
              <button
                type="button"
                className={`catat-pill-chip flex-1 ${expenseSource === 'PRIBADI' ? 'active' : ''}`}
                aria-pressed={expenseSource === 'PRIBADI'}
                onClick={() => setExpenseSource('PRIBADI')}
              >
                Uang Pribadi
              </button>
            </div>
          </>
        )}

        {/* PRIVE: Quick Amounts */}
        {mode === 'PRIVE' && (
          <div className="catat-chip-pair" style={{ flexWrap: 'wrap' }}>
            {PRIVE_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                className={`catat-pill-chip ${numericAmount === amt ? 'active' : ''}`}
                aria-pressed={numericAmount === amt}
                onClick={() => setAmountStr(String(amt))}
              >
                Rp {fmtId(amt)}
              </button>
            ))}
          </div>
        )}

        {/* 2-Column Tanggal & Catatan */}
        <div className="catat-meta-pair">
          <div className="catat-meta-field">
            <label htmlFor="catat-sheet-date">Tanggal</label>
            <div className="catat-date-input-wrap">
              <Calendar size={15} className="catat-date-icon" aria-hidden="true" />
              <input
                id="catat-sheet-date"
                type="date"
                max={toLocalDateKey()}
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
              />
            </div>
          </div>
          <div className="catat-meta-field">
            <label htmlFor="catat-sheet-notes">Catatan</label>
            <input
              id="catat-sheet-notes"
              type="text"
              placeholder="opsional"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Full-Width Simpan CTA */}
        <button
          type="button"
          className="catat-submit-cta"
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          {isSyncing ? 'Menyimpan...' : 'Simpan'}
        </button>
      </div>
    </ResponsiveSheet>
  );
}
