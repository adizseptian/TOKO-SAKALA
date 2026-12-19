import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem, UnifiedHistoryItem } from '@/screens/appShared';
import type { TokoSakalaPayload } from '@/storage';
import { normalizeProductQuery } from '@/utils/productNameSuggestions';
import type { QuickCommandDef } from '@/utils/commandPalettePrefs';

export type CommandPaletteGroupId =
  | 'PERINTAH'
  | 'KATALOG_STOK'
  | 'BELANJA_BATCH'
  | 'BIAYA_DISKON'
  | 'RIWAYAT'
  | 'SIKLUS_PERIODE';

export const COMMAND_PALETTE_GROUP_META: ReadonlyArray<{
  id: CommandPaletteGroupId;
  label: string;
}> = [
  { id: 'KATALOG_STOK', label: 'Katalog / Stok' },
  { id: 'BELANJA_BATCH', label: 'Belanja / Batch' },
  { id: 'BIAYA_DISKON', label: 'Biaya & Diskon' },
  { id: 'RIWAYAT', label: 'Riwayat Catatan' },
  { id: 'SIKLUS_PERIODE', label: 'Siklus / Periode' },
  { id: 'PERINTAH', label: 'Pintasan Cepat' },
];

export type CommandPaletteTarget =
  | { kind: 'quick_command'; commandId: string }
  | { kind: 'catalog_product'; productId: string; openStockCheck?: boolean }
  | { kind: 'belanja_product'; productId: string; purchaseId?: string }
  | { kind: 'biaya_entry'; expenseId?: string; isDiscount: boolean }
  | { kind: 'history_item'; historyId: string; queryHint: string }
  | { kind: 'cycle_or_period'; cycleNumber?: number; closedPeriodId?: string; isCurrent?: boolean };

export interface CommandPaletteEntry {
  id: string;
  group: CommandPaletteGroupId;
  title: string;
  subtitle: string;
  metaRight?: string;
  badgeText?: string;
  searchText: string;
  priorityBoost: number;
  target: CommandPaletteTarget;
}

export interface CommandPaletteSearchGroup {
  id: CommandPaletteGroupId;
  label: string;
  items: CommandPaletteEntry[];
  totalMatches: number;
}

export interface CommandPalettePredictionResult {
  query: string;
  normalizedQuery: string;
  groups: CommandPaletteSearchGroup[];
  flatItems: CommandPaletteEntry[];
  totalCount: number;
}

const fmtRupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)))}`;

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

function buildSearchBlob(parts: Array<string | number | undefined | null>): string {
  return normalizeProductQuery(parts.filter(Boolean).join(' '));
}

function scoreEntry(entry: CommandPaletteEntry, queryNorm: string, tokens: string[]): number | null {
  const titleNorm = normalizeProductQuery(entry.title);
  const haystack = entry.searchText;
  for (const token of tokens) {
    if (!haystack.includes(token)) return null;
  }

  let score = 0;
  if (titleNorm === queryNorm) score = 1000;
  else if (titleNorm.startsWith(queryNorm)) score = 700;
  else if (titleNorm.split(' ').some((w) => w.startsWith(queryNorm))) score = 500;
  else if (titleNorm.includes(queryNorm)) score = 350;
  else if (haystack.includes(queryNorm)) score = 200;
  else score = 120;

  return score + entry.priorityBoost;
}

export function buildCommandPaletteIndex(params: {
  catalogList: readonly ProductItem[];
  docPayload: TokoSakalaPayload;
  storeSummary: StoreFinancialSummary;
  allHistoryItems: readonly UnifiedHistoryItem[];
  depositCycles: readonly DepositCycleSummary[];
  quickCommands: readonly QuickCommandDef[];
}): CommandPaletteEntry[] {
  const {
    catalogList,
    docPayload,
    storeSummary,
    allHistoryItems,
    depositCycles,
    quickCommands,
  } = params;

  const entries: CommandPaletteEntry[] = [];
  const catalogById = new Map(catalogList.map((p) => [p.id, p]));
  const closedPeriods = docPayload.closedPeriods || [];

  // 1. Katalog / Stok
  for (const product of catalogList) {
    const stockPool = storeSummary.stockByProduct.get(product.id);
    const avail = stockPool?.availableUnits ?? 0;
    const isArchived = product.active === false;
    const statusText = isArchived ? 'Arsip' : avail > 0 ? `${avail} pcs` : 'Stok habis (0 pcs)';

    entries.push({
      id: `cat-${product.id}`,
      group: 'KATALOG_STOK',
      title: product.name,
      subtitle: `${product.category} · ${product.unit} · Jual ${fmtRupiah(product.sellingPricePerUnit)}`,
      metaRight: statusText,
      badgeText: isArchived ? 'Arsip' : avail === 0 ? '0 pcs' : undefined,
      searchText: buildSearchBlob([
        product.name,
        product.category,
        product.unit,
        statusText,
        'katalog stok cek produk',
      ]),
      priorityBoost: isArchived ? 5 : avail > 0 ? 35 : 20,
      target: { kind: 'catalog_product', productId: product.id },
    });
  }

  // 2. Belanja / Batch (recorded batches + direct quick batch starter per product)
  for (const purch of docPayload.purchaseRecords || []) {
    const prod = catalogById.get(purch.productId);
    const prodName = prod?.name || 'Barang';
    const pcs = purch.packs * purch.unitsPerPack;
    const closed = findClosedPeriodForDate(closedPeriods, purch.occurredAt);
    const dateLabel = formatShortDate(purch.occurredAt);
    entries.push({
      id: `purch-${purch.id}`,
      group: 'BELANJA_BATCH',
      title: `Batch ${prodName}`,
      subtitle: `${purch.packs} kemasan (${pcs} pcs) · ${dateLabel}${purch.receiptRef ? ` · ${purch.receiptRef}` : ''}`,
      metaRight: fmtRupiah(purch.totalCost),
      badgeText: closed ? 'Periode tutup' : 'Periode aktif',
      searchText: buildSearchBlob([
        prodName,
        purch.receiptRef,
        dateLabel,
        'belanja batch kulakan restok masuk nota',
      ]),
      priorityBoost: closed ? 12 : 28,
      target: { kind: 'belanja_product', productId: purch.productId, purchaseId: purch.id },
    });
  }

  for (const mov of docPayload.stockMovements || []) {
    if (mov.type !== 'IN_PURCHASE') continue;
    // Avoid duplicating movement when a matching purchaseRecord exists closely
    const hasMatchingPurchase = (docPayload.purchaseRecords || []).some(
      (p) =>
        p.productId === mov.productId &&
        p.occurredAt === mov.occurredAt &&
        p.packs * p.unitsPerPack === mov.quantity,
    );
    if (hasMatchingPurchase) continue;
    const prod = catalogById.get(mov.productId);
    const prodName = prod?.name || 'Barang';
    const closed = findClosedPeriodForDate(closedPeriods, mov.occurredAt);
    const dateLabel = formatShortDate(mov.occurredAt);
    entries.push({
      id: `mov-in-${mov.id}`,
      group: 'BELANJA_BATCH',
      title: `Stok Masuk ${prodName}`,
      subtitle: `+${mov.quantity} pcs · ${dateLabel}${mov.notes ? ` · ${mov.notes}` : ''}`,
      metaRight: `+${mov.quantity} pcs`,
      badgeText: closed ? 'Periode tutup' : 'Restok',
      searchText: buildSearchBlob([prodName, mov.notes, dateLabel, 'belanja batch stok masuk restok']),
      priorityBoost: 18,
      target: { kind: 'belanja_product', productId: mov.productId },
    });
  }

  for (const product of catalogList) {
    entries.push({
      id: `quick-buy-${product.id}`,
      group: 'BELANJA_BATCH',
      title: `Catat Belanja: ${product.name}`,
      subtitle: `Tambah batch baru di periode aktif (${product.unit})`,
      metaRight: 'Batch Baru',
      searchText: buildSearchBlob([product.name, product.category, product.unit, 'catat belanja batch baru restok']),
      priorityBoost: 24,
      target: { kind: 'belanja_product', productId: product.id },
    });
  }

  // 3. Biaya & Diskon
  for (const exp of docPayload.expenses || []) {
    const isDiscount = exp.expenseCategory === 'DISKON';
    const closed = findClosedPeriodForDate(closedPeriods, exp.occurredAt);
    const dateLabel = formatShortDate(exp.occurredAt);
    entries.push({
      id: `exp-${exp.id}`,
      group: 'BIAYA_DISKON',
      title: exp.description,
      subtitle: `${isDiscount ? 'Diskon' : 'Biaya Operasional'} · ${dateLabel}${exp.discountDay ? ` · ${exp.discountDay}` : ''}`,
      metaRight: fmtRupiah(exp.amount),
      badgeText: isDiscount ? 'Diskon' : closed ? 'Periode tutup' : 'Operasional',
      searchText: buildSearchBlob([
        exp.description,
        exp.discountDay,
        isDiscount ? 'diskon potongan harga biaya' : 'biaya operasional pengeluaran',
        dateLabel,
      ]),
      priorityBoost: isDiscount ? 30 : 24,
      target: { kind: 'biaya_entry', expenseId: exp.id, isDiscount },
    });
  }

  // Contextual quick actions for Biaya & Diskon
  entries.push(
    {
      id: 'biaya-quick-operasional',
      group: 'BIAYA_DISKON',
      title: 'Catat Biaya Operasional Baru',
      subtitle: 'Plastik, gas, es batu, listrik, atau pengeluaran toko',
      metaRight: 'Buka Form',
      searchText: buildSearchBlob(['catat biaya operasional pengeluaran plastik gas listrik es batu']),
      priorityBoost: 15,
      target: { kind: 'biaya_entry', isDiscount: false },
    },
    {
      id: 'biaya-quick-diskon',
      group: 'BIAYA_DISKON',
      title: 'Catat Diskon Baru',
      subtitle: 'Potongan harga atau promo (tercatat di Biaya)',
      metaRight: 'Buka Form',
      searchText: buildSearchBlob(['catat diskon promo potongan harga biaya']),
      priorityBoost: 15,
      target: { kind: 'biaya_entry', isDiscount: true },
    },
  );

  // 4. Riwayat Catatan
  for (const item of allHistoryItems) {
    entries.push({
      id: `hist-${item.id}`,
      group: 'RIWAYAT',
      title: item.summary,
      subtitle: `${item.typeLabel} · ${formatShortDate(item.time)}${item.isLockedByPeriod ? ' · Terkunci periode tutup' : ''}`,
      metaRight: item.nominalText || undefined,
      badgeText: item.typeLabel,
      searchText: buildSearchBlob([
        item.summary,
        item.typeLabel,
        item.detailTitle,
        item.detailNote,
        item.nominalText,
        formatShortDate(item.time),
        'riwayat catatan log',
      ]),
      priorityBoost: item.isLockedByPeriod ? 12 : 22,
      target: { kind: 'history_item', historyId: item.id, queryHint: item.summary },
    });
  }

  // 5. Siklus / Periode
  for (const cp of closedPeriods) {
    const startMs = Date.parse(cp.periodStart);
    const endMs = Date.parse(cp.periodEnd);
    const relatedNames = new Set<string>();
    const addIfInPeriod = (productId: string, occurredAt: string) => {
      const t = Date.parse(occurredAt);
      if (Number.isFinite(t) && t >= startMs && t <= endMs) {
        const name = catalogById.get(productId)?.name;
        if (name) relatedNames.add(name);
      }
    };
    for (const p of docPayload.purchaseRecords || []) addIfInPeriod(p.productId, p.occurredAt);
    for (const m of docPayload.stockMovements || []) addIfInPeriod(m.productId, m.occurredAt);
    for (const s of docPayload.salesRecords || []) addIfInPeriod(s.productId, s.occurredAt);

    const periodTitle = cp.label?.trim() || `Periode Tutup (${formatShortDate(cp.periodStart)} - ${formatShortDate(cp.periodEnd)})`;
    const sampleNames = Array.from(relatedNames).slice(0, 4).join(', ');
    entries.push({
      id: `period-${cp.id}`,
      group: 'SIKLUS_PERIODE',
      title: periodTitle,
      subtitle: sampleNames ? `Terkunci · Memuat: ${sampleNames}` : 'Snapshot periode tertutup & terisolasi',
      metaRight: fmtRupiah(cp.totalSales),
      badgeText: 'Tutup Periode',
      searchText: buildSearchBlob([
        periodTitle,
        cp.notes,
        Array.from(relatedNames).join(' '),
        'tutup periode siklus terkunci snapshot',
      ]),
      priorityBoost: 22,
      target: { kind: 'cycle_or_period', closedPeriodId: cp.id },
    });
  }

  for (const cycle of depositCycles) {
    const cycleProductNames = new Set<string>();
    for (const p of cycle.purchases) {
      const name = catalogById.get(p.productId)?.name || p.productName;
      if (name) cycleProductNames.add(name);
    }
    for (const c of cycle.carryOverItems) {
      if (c.productName) cycleProductNames.add(c.productName);
    }
    for (const e of cycle.endingStockItems) {
      if (e.productName) cycleProductNames.add(e.productName);
    }
    const sampleProducts = Array.from(cycleProductNames).slice(0, 4).join(', ');
    const expenseKeywords = cycle.expensesList.map((e) => e.description).join(' ');
    const title = cycle.isCurrent ? `Siklus #${cycle.cycleNumber} (Aktif)` : `Siklus #${cycle.cycleNumber}`;
    entries.push({
      id: `cycle-${cycle.cycleNumber}`,
      group: 'SIKLUS_PERIODE',
      title,
      subtitle: sampleProducts
        ? `Periode ${cycle.isCurrent ? 'berjalan' : cycle.depositStatus.toLowerCase()} · Memuat: ${sampleProducts}`
        : `Setoran ${cycle.depositStatus.toLowerCase()}`,
      metaRight: fmtRupiah(cycle.expectedDeposit),
      badgeText: cycle.isCurrent ? 'Aktif' : cycle.depositStatus,
      searchText: buildSearchBlob([
        title,
        Array.from(cycleProductNames).join(' '),
        expenseKeywords,
        cycle.depositNotes,
        'siklus periode setoran berjalan',
      ]),
      priorityBoost: cycle.isCurrent ? 28 : 16,
      target: { kind: 'cycle_or_period', cycleNumber: cycle.cycleNumber, isCurrent: cycle.isCurrent },
    });
  }

  // Quick Commands (matched too when typing a command word like "belanja", "setoran", "tutup")
  for (const cmd of quickCommands) {
    entries.push({
      id: `qcmd-${cmd.id}`,
      group: 'PERINTAH',
      title: cmd.label,
      subtitle: cmd.subtitle,
      metaRight: 'Pintasan',
      searchText: buildSearchBlob([cmd.label, cmd.subtitle, cmd.keywords]),
      priorityBoost: 10,
      target: { kind: 'quick_command', commandId: cmd.id },
    });
  }

  return entries;
}

export function searchCommandPaletteIndex(
  index: readonly CommandPaletteEntry[],
  rawQuery: string,
  maxPerGroup = 4,
): CommandPalettePredictionResult {
  const normalizedQuery = normalizeProductQuery(rawQuery);
  if (!normalizedQuery) {
    return {
      query: rawQuery,
      normalizedQuery: '',
      groups: [],
      flatItems: [],
      totalCount: 0,
    };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const scoredByGroup = new Map<CommandPaletteGroupId, Array<{ entry: CommandPaletteEntry; score: number }>>();

  for (const entry of index) {
    const score = scoreEntry(entry, normalizedQuery, tokens);
    if (score === null) continue;
    let bucket = scoredByGroup.get(entry.group);
    if (!bucket) {
      bucket = [];
      scoredByGroup.set(entry.group, bucket);
    }
    bucket.push({ entry, score });
  }

  const groups: CommandPaletteSearchGroup[] = [];
  const flatItems: CommandPaletteEntry[] = [];
  let totalCount = 0;

  for (const groupMeta of COMMAND_PALETTE_GROUP_META) {
    const bucket = scoredByGroup.get(groupMeta.id);
    if (!bucket || bucket.length === 0) continue;
    bucket.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.entry.title.localeCompare(b.entry.title, 'id-ID');
    });
    const totalMatches = bucket.length;
    totalCount += totalMatches;
    const sliced = bucket.slice(0, maxPerGroup).map((x) => x.entry);
    groups.push({
      id: groupMeta.id,
      label: groupMeta.label,
      items: sliced,
      totalMatches,
    });
    flatItems.push(...sliced);
  }

  return {
    query: rawQuery,
    normalizedQuery,
    groups,
    flatItems,
    totalCount,
  };
}
