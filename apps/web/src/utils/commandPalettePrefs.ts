export interface QuickCommandDef {
  id: string;
  label: string;
  subtitle: string;
  keywords: string;
}

export const DEFAULT_QUICK_COMMANDS: readonly QuickCommandDef[] = [
  {
    id: 'cmd-catat-belanja',
    label: 'Catat Belanja',
    subtitle: 'Restok atau batch belanja periode aktif',
    keywords: 'belanja restok stok masuk batch kulakan nota',
  },
  {
    id: 'cmd-catat-biaya',
    label: 'Catat Biaya & Diskon',
    subtitle: 'Pengeluaran operasional atau potongan diskon',
    keywords: 'biaya pengeluaran diskon listrik plastik gas potongan',
  },
  {
    id: 'cmd-cek-stok',
    label: 'Cek Sisa Stok',
    subtitle: 'Hitung fisik rak dan penjualan berjalan',
    keywords: 'cek sisa stok fisik opname penjualan laku',
  },
  {
    id: 'cmd-setoran',
    label: 'Setoran Mitra',
    subtitle: 'Terima atau cocokkan uang setoran toko',
    keywords: 'setoran mitra kasir uang laci serah terima',
  },
  {
    id: 'cmd-tambah-produk',
    label: 'Tambah Produk Baru',
    subtitle: 'Daftarkan barang atau pakai saran barang lama',
    keywords: 'produk baru tambah barang katalog master item',
  },
  {
    id: 'cmd-riwayat',
    label: 'Riwayat Catatan',
    subtitle: 'Telusuri semua transaksi dan koreksi',
    keywords: 'riwayat catatan log transaksi history detail',
  },
  {
    id: 'cmd-tutup-periode',
    label: 'Tutup Periode & Koreksi',
    subtitle: 'Kunci laporan periode dan kelola siklus',
    keywords: 'tutup periode siklus koreksi snapshot kunci laporan',
  },
  {
    id: 'cmd-laporan',
    label: 'Ringkasan & Laporan',
    subtitle: 'Omzet bersih, saldo akhir, dan analisa',
    keywords: 'laporan ringkasan omzet saldo laba modal',
  },
  {
    id: 'cmd-scan-nota',
    label: 'Scan Foto Nota',
    subtitle: 'Baca struk kulakan ke form belanja',
    keywords: 'scan foto nota ocr struk baca gambar',
  },
] as const;

export const CMD_PALETTE_PREFS_STORAGE_KEY = 'toko_sakala_cmd_palette_prefs_v1';

export interface CommandPalettePrefs {
  pinnedIds: string[];
  orderIds: string[];
}

const VALID_COMMAND_IDS = new Set(DEFAULT_QUICK_COMMANDS.map((c) => c.id));
const DEFAULT_PINNED_IDS = ['cmd-catat-belanja', 'cmd-catat-biaya', 'cmd-cek-stok', 'cmd-setoran'];
const DEFAULT_ORDER_IDS = DEFAULT_QUICK_COMMANDS.map((c) => c.id);

export function sanitizeCommandPalettePrefs(raw: Partial<CommandPalettePrefs> | null | undefined): CommandPalettePrefs {
  const seenOrder = new Set<string>();
  const orderIds: string[] = [];

  for (const id of raw?.orderIds ?? []) {
    if (VALID_COMMAND_IDS.has(id) && !seenOrder.has(id)) {
      seenOrder.add(id);
      orderIds.push(id);
    }
  }
  for (const id of DEFAULT_ORDER_IDS) {
    if (!seenOrder.has(id)) {
      seenOrder.add(id);
      orderIds.push(id);
    }
  }

  const seenPinned = new Set<string>();
  const pinnedIds: string[] = [];
  const sourcePinned = Array.isArray(raw?.pinnedIds) ? raw.pinnedIds : DEFAULT_PINNED_IDS;
  for (const id of sourcePinned) {
    if (VALID_COMMAND_IDS.has(id) && !seenPinned.has(id)) {
      seenPinned.add(id);
      pinnedIds.push(id);
    }
  }

  return { pinnedIds, orderIds };
}

export function loadCommandPalettePrefs(): CommandPalettePrefs {
  if (typeof localStorage === 'undefined') {
    return sanitizeCommandPalettePrefs(null);
  }
  try {
    const raw = localStorage.getItem(CMD_PALETTE_PREFS_STORAGE_KEY);
    if (!raw) return sanitizeCommandPalettePrefs(null);
    return sanitizeCommandPalettePrefs(JSON.parse(raw) as Partial<CommandPalettePrefs>);
  } catch {
    return sanitizeCommandPalettePrefs(null);
  }
}

export function saveCommandPalettePrefs(prefs: CommandPalettePrefs): CommandPalettePrefs {
  const clean = sanitizeCommandPalettePrefs(prefs);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CMD_PALETTE_PREFS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors in restricted webviews.
    }
  }
  return clean;
}

export function togglePinQuickCommand(prefs: CommandPalettePrefs, id: string): CommandPalettePrefs {
  if (!VALID_COMMAND_IDS.has(id)) return prefs;
  const isPinned = prefs.pinnedIds.includes(id);
  const pinnedIds = isPinned
    ? prefs.pinnedIds.filter((x) => x !== id)
    : [...prefs.pinnedIds, id];
  return sanitizeCommandPalettePrefs({ ...prefs, pinnedIds });
}

export function moveQuickCommand(
  prefs: CommandPalettePrefs,
  id: string,
  direction: 'up' | 'down',
): CommandPalettePrefs {
  const idx = prefs.orderIds.indexOf(id);
  if (idx < 0) return prefs;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= prefs.orderIds.length) return prefs;
  const nextOrder = [...prefs.orderIds];
  [nextOrder[idx], nextOrder[swapIdx]] = [nextOrder[swapIdx], nextOrder[idx]];
  return sanitizeCommandPalettePrefs({ ...prefs, orderIds: nextOrder });
}

export function getOrderedQuickCommands(prefs: CommandPalettePrefs): {
  pinned: QuickCommandDef[];
  others: QuickCommandDef[];
  allOrdered: QuickCommandDef[];
} {
  const byId = new Map(DEFAULT_QUICK_COMMANDS.map((c) => [c.id, c]));
  const allOrdered = prefs.orderIds
    .map((id) => byId.get(id))
    .filter((c): c is QuickCommandDef => Boolean(c));
  const pinnedSet = new Set(prefs.pinnedIds);
  const pinned = allOrdered.filter((c) => pinnedSet.has(c.id));
  const others = allOrdered.filter((c) => !pinnedSet.has(c.id));
  return { pinned, others, allOrdered };
}
