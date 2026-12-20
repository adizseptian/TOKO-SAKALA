import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronRight,
  History,
  Package,
  Pin,
  PinOff,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import {
  buildCommandPaletteIndex,
  searchCommandPaletteIndex,
  type CommandPaletteEntry,
  type CommandPaletteGroupId,
  type CommandPaletteTarget,
} from '@/utils/commandPaletteIndex';
import {
  getOrderedQuickCommands,
  moveQuickCommand,
  sanitizeCommandPalettePrefs,
  togglePinQuickCommand,
  type CommandPalettePrefs,
  type QuickCommandDef,
} from '@/utils/commandPalettePrefs';
import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem, UnifiedHistoryItem } from '@/screens/appShared';
import type { TokoSakalaPayload } from '@/storage';

export interface CommandPaletteSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogList: readonly ProductItem[];
  docPayload: TokoSakalaPayload;
  storeSummary: StoreFinancialSummary;
  allHistoryItems: readonly UnifiedHistoryItem[];
  depositCycles: readonly DepositCycleSummary[];
  prefs: CommandPalettePrefs;
  onChangePrefs: (next: CommandPalettePrefs) => void;
  onExecuteTarget: (target: CommandPaletteTarget) => void;
  onCreateProductFromQuery: (query: string) => void;
  needsReview?: boolean;
  uncheckedCount?: number;
  hasOutstandingHandover?: boolean;
  syncOnline?: boolean;
  onQuickNavigate?: (screen: 'stok' | 'setoran') => void;
}

function getGroupIcon(group: CommandPaletteGroupId) {
  switch (group) {
    case 'KATALOG_STOK':
      return <Package size={15} strokeWidth={2.1} aria-hidden="true" />;
    case 'BELANJA_BATCH':
      return <ShoppingBag size={15} strokeWidth={2.1} aria-hidden="true" />;
    case 'BIAYA_DISKON':
      return <Receipt size={15} strokeWidth={2.1} aria-hidden="true" />;
    case 'RIWAYAT':
      return <History size={15} strokeWidth={2.1} aria-hidden="true" />;
    case 'SIKLUS_PERIODE':
      return <CalendarClock size={15} strokeWidth={2.1} aria-hidden="true" />;
    case 'PERINTAH':
    default:
      return <Search size={15} strokeWidth={2.1} aria-hidden="true" />;
  }
}

function renderHighlightedTitle(title: string, query: string) {
  const cleanQuery = query.trim();
  if (!cleanQuery) return title;
  const idx = title.toLowerCase().indexOf(cleanQuery.toLowerCase());
  if (idx < 0) return title;
  const before = title.slice(0, idx);
  const match = title.slice(idx, idx + cleanQuery.length);
  const after = title.slice(idx + cleanQuery.length);
  return (
    <>
      {before}
      <mark className="cmd-match-highlight">{match}</mark>
      {after}
    </>
  );
}

export function CommandPaletteSheet({
  open,
  onOpenChange,
  catalogList,
  docPayload,
  storeSummary,
  allHistoryItems,
  depositCycles,
  prefs,
  onChangePrefs,
  onExecuteTarget,
  onCreateProductFromQuery,
  needsReview = false,
  uncheckedCount = 0,
  hasOutstandingHandover = false,
  syncOnline = true,
  onQuickNavigate,
}: CommandPaletteSheetProps) {
  const [query, setQuery] = useState('');
  const [customizeMode, setCustomizeMode] = useState(false);
  const [activeFlatIndex, setActiveFlatIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const orderedCommands = useMemo(() => getOrderedQuickCommands(prefs), [prefs]);

  const index = useMemo(
    () =>
      buildCommandPaletteIndex({
        catalogList,
        docPayload,
        storeSummary,
        allHistoryItems,
        depositCycles,
        quickCommands: orderedCommands.allOrdered,
      }),
    [catalogList, docPayload, storeSummary, allHistoryItems, depositCycles, orderedCommands.allOrdered],
  );

  const predictions = useMemo(
    () => searchCommandPaletteIndex(index, query, 4),
    [index, query],
  );

  const pinnedEntries: CommandPaletteEntry[] = useMemo(
    () =>
      orderedCommands.pinned.map((cmd) => ({
        id: `pin-${cmd.id}`,
        group: 'PERINTAH',
        title: cmd.label,
        subtitle: cmd.subtitle,
        searchText: cmd.keywords,
        priorityBoost: 0,
        target: { kind: 'quick_command', commandId: cmd.id },
      })),
    [orderedCommands.pinned],
  );

  const unpinnedEntries: CommandPaletteEntry[] = useMemo(
    () =>
      orderedCommands.others.map((cmd) => ({
        id: `cmd-${cmd.id}`,
        group: 'PERINTAH',
        title: cmd.label,
        subtitle: cmd.subtitle,
        searchText: cmd.keywords,
        priorityBoost: 0,
        target: { kind: 'quick_command', commandId: cmd.id },
      })),
    [orderedCommands.others],
  );

  const isSearching = !customizeMode && query.trim().length > 0;
  const visibleFlatEntries = useMemo(() => {
    if (isSearching) return predictions.flatItems;
    return [...pinnedEntries, ...unpinnedEntries];
  }, [isSearching, predictions.flatItems, pinnedEntries, unpinnedEntries]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCustomizeMode(false);
      setActiveFlatIndex(0);
      return;
    }
    if (!customizeMode) {
      const rafId = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    return undefined;
  }, [open, customizeMode]);

  useEffect(() => {
    setActiveFlatIndex(0);
  }, [query]);

  const handleSelectEntry = (entry: CommandPaletteEntry) => {
    onOpenChange(false);
    onExecuteTarget(entry.target);
  };

  const handleSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (visibleFlatEntries.length === 0) {
      if (e.key === 'Escape' && query) {
        e.preventDefault();
        setQuery('');
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveFlatIndex((prev) => (prev + 1) % visibleFlatEntries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveFlatIndex((prev) => (prev - 1 + visibleFlatEntries.length) % visibleFlatEntries.length);
    } else if (e.key === 'Enter') {
      const target = visibleFlatEntries[activeFlatIndex];
      if (target) {
        e.preventDefault();
        handleSelectEntry(target);
      }
    }
  };

  const activeEntryId = visibleFlatEntries[activeFlatIndex]?.id;

  const headerActions = (
    <button
      type="button"
      className={`cmd-customize-toggle ${customizeMode ? 'active' : ''}`}
      aria-pressed={customizeMode}
      onClick={() => setCustomizeMode((prev) => !prev)}
    >
      <SlidersHorizontal size={14} strokeWidth={2.2} aria-hidden="true" />
      <span>{customizeMode ? 'Selesai' : 'Atur'}</span>
    </button>
  );

  const renderEntryRow = (entry: CommandPaletteEntry, flatIdx: number, compactOneLine = false) => {
    const isActive = flatIdx === activeFlatIndex;
    return (
      <button
        key={entry.id}
        id={`cmd-option-${entry.id}`}
        type="button"
        role="option"
        aria-selected={isActive}
        className={`cmd-result-row ${compactOneLine ? 'is-compact' : ''} ${isActive ? 'is-active' : ''}`}
        onMouseEnter={() => setActiveFlatIndex(flatIdx)}
        onClick={() => handleSelectEntry(entry)}
      >
        <span className="cmd-result-icon">{getGroupIcon(entry.group)}</span>
        <span className="cmd-result-copy">
          <span className="cmd-result-title">
            {isSearching ? renderHighlightedTitle(entry.title, query) : entry.title}
          </span>
          {!compactOneLine && (
            <span className="cmd-result-sub tabular-nums">{entry.subtitle}</span>
          )}
        </span>
        <span className="cmd-result-right">
          {entry.metaRight && (
            <span className="cmd-result-metric tabular-nums">{entry.metaRight}</span>
          )}
          {entry.badgeText && (
            <span className="cmd-result-badge">{entry.badgeText}</span>
          )}
          <ChevronRight size={15} strokeWidth={2.1} className="cmd-result-arrow" aria-hidden="true" />
        </span>
      </button>
    );
  };

  const renderCustomizeRow = (cmd: QuickCommandDef, idx: number, total: number) => {
    const isPinned = prefs.pinnedIds.includes(cmd.id);
    return (
      <div key={cmd.id} className="cmd-customize-row">
        <span className="cmd-customize-label">{cmd.label}</span>
        <div className="cmd-customize-actions">
          <button
            type="button"
            className={`cmd-customize-btn ${isPinned ? 'is-pinned' : ''}`}
            aria-pressed={isPinned}
            aria-label={isPinned ? `Lepas sematan ${cmd.label}` : `Sematkan ${cmd.label}`}
            onClick={() => onChangePrefs(togglePinQuickCommand(prefs, cmd.id))}
          >
            {isPinned ? <Pin size={15} aria-hidden="true" /> : <PinOff size={15} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="cmd-customize-btn"
            disabled={idx === 0}
            aria-label={`Geser ${cmd.label} ke atas`}
            onClick={() => onChangePrefs(moveQuickCommand(prefs, cmd.id, 'up'))}
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cmd-customize-btn"
            disabled={idx === total - 1}
            aria-label={`Geser ${cmd.label} ke bawah`}
            onClick={() => onChangePrefs(moveQuickCommand(prefs, cmd.id, 'down'))}
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={customizeMode ? 'Atur Pintasan' : 'Cari'}
      headerActions={headerActions}
      disableAnimation
      size="default"
      zIndex={12100}
    >
      <div className="cmd-palette-shell">
        {!customizeMode && (
          <div className="cmd-search-bar" data-vaul-no-drag="true">
            <label htmlFor="command-palette-input" className="sr-only">
              Cari barang, transaksi, atau pintasan
            </label>
            <span className="cmd-search-icon" aria-hidden="true">
              <Search size={18} strokeWidth={2.2} />
            </span>
            <input
              ref={inputRef}
              id="command-palette-input"
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-palette-results"
              aria-activedescendant={activeEntryId ? `cmd-option-${activeEntryId}` : undefined}
              data-vaul-no-drag="true"
              className="cmd-search-input"
              placeholder="Ketik barang, biaya, atau menu..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
            {query.length > 0 && (
              <button
                type="button"
                className="cmd-search-clear"
                aria-label="Hapus kata kunci pencarian"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
              >
                <X size={16} strokeWidth={2.3} />
              </button>
            )}
          </div>
        )}

        {customizeMode ? (
          <div className="cmd-group-card">
            <div className="cmd-group-head">
              <span className="cmd-group-title">
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Urutan Pintasan</span>
              </span>
              <button
                type="button"
                className="cmd-reset-prefs-btn"
                onClick={() => onChangePrefs(sanitizeCommandPalettePrefs(null))}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
            <div className="cmd-customize-list">
              {orderedCommands.allOrdered.map((cmd, idx, arr) =>
                renderCustomizeRow(cmd, idx, arr.length),
              )}
            </div>
          </div>
        ) : (
          <div id="command-palette-results" role="listbox" aria-label="Hasil prediksi dan pintasan" className="cmd-results-scroll">
            {isSearching ? (
              predictions.groups.length === 0 ? (
                <div className="cmd-empty-state">
                  <SakalaCompanionSpot
                    variant="empty"
                    mood="curious"
                    size={72}
                    tips={[
                      `Produk "${query.trim()}" belum ketemu, coba kata lain atau daftarkan baru ya.`,
                      'Ketuk tombol di bawah untuk langsung tambah produk ke katalog.',
                    ]}
                    action={
                      <div className="cmd-empty-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: '44px' }}
                          onClick={() => {
                            const clean = query.trim();
                            onOpenChange(false);
                            onCreateProductFromQuery(clean);
                          }}
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>Catat &ldquo;{query.trim()}&rdquo; Baru</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-paper"
                          style={{ minHeight: '44px' }}
                          onClick={() => {
                            setQuery('');
                            inputRef.current?.focus();
                          }}
                        >
                          Reset
                        </button>
                      </div>
                    }
                  />
                </div>
              ) : (
                <div className="cmd-groups-stack">
                  <div className="cmd-prediction-summary tabular-nums">
                    {predictions.totalCount} hasil untuk &ldquo;{query.trim()}&rdquo; di {predictions.groups.length} bagian
                  </div>
                  {(() => {
                    let runningIdx = 0;
                    return predictions.groups.map((group) => (
                      <section key={group.id} className="cmd-group-card" aria-label={group.label}>
                        <div className="cmd-group-head">
                          <span className="cmd-group-title">
                            {getGroupIcon(group.id)}
                            <span>{group.label}</span>
                          </span>
                          <span className="cmd-group-count tabular-nums">
                            {group.totalMatches > group.items.length
                              ? `${group.items.length} dari ${group.totalMatches}`
                              : `${group.totalMatches}`}
                          </span>
                        </div>
                        <div className="cmd-group-list">
                          {group.items.map((item) => {
                            const row = renderEntryRow(item, runningIdx);
                            runningIdx += 1;
                            return row;
                          })}
                        </div>
                      </section>
                    ));
                  })()}
                </div>
              )
            ) : (
              <div className="cmd-groups-stack">
                <SakalaCompanionSpot
                  variant="strip"
                  size={50}
                  locomotion={syncOnline ? 'patrol' : 'settle'}
                  mood={
                    !syncOnline
                      ? 'calm'
                      : uncheckedCount > 0 || needsReview
                      ? 'nudge'
                      : hasOutstandingHandover
                      ? 'curious'
                      : 'idle'
                  }
                  tone={
                    !syncOnline || uncheckedCount > 0 || needsReview
                      ? 'warning'
                      : hasOutstandingHandover
                      ? 'ready'
                      : 'neutral'
                  }
                  kicker={
                    !syncOnline
                      ? 'Jaringan Terputus'
                      : uncheckedCount > 0 || needsReview
                      ? 'Pengingat Stok'
                      : hasOutstandingHandover
                      ? 'Siap Disetor'
                      : 'Cari & Pintasan SAKA'
                  }
                  tips={
                    !syncOnline
                      ? [
                          'Sinyal lagi putus, catatan aman. Kamu tetap bisa cek info produk di sini.',
                          'Coba segarkan lagi saat koneksi sudah stabil ya.',
                        ]
                      : uncheckedCount > 0 || needsReview
                      ? [
                          uncheckedCount > 0
                            ? `${uncheckedCount} produk belum ada stok awal — cek stok dulu biar angka penjualan pasti.`
                            : 'Ada sisa stok fisik yang belum dicek — lanjut cek stok yuk.',
                          'Ketik nama barang di atas untuk lompat cepat ke produknya.',
                        ]
                      : hasOutstandingHandover
                      ? [
                          'Stok rapi & setoran menunggu dihitung. Ketuk Setoran untuk langsung cocokkan kas.',
                          'Ketik nama menu atau produk di atas untuk navigasi instan.',
                        ]
                      : [
                          'Ketik nama barang, biaya, atau menu di atas untuk langsung lompat ke sana.',
                          'Ketuk Atur di kanan atas untuk menyematkan menu yang paling sering dipakai.',
                        ]
                  }
                  action={
                    syncOnline && (uncheckedCount > 0 || needsReview) && onQuickNavigate ? (
                      <button
                        type="button"
                        className="sakala-companion-strip-btn"
                        onClick={() => {
                          onOpenChange(false);
                          onQuickNavigate('stok');
                        }}
                      >
                        Cek Stok
                      </button>
                    ) : syncOnline && hasOutstandingHandover && onQuickNavigate ? (
                      <button
                        type="button"
                        className="sakala-companion-strip-btn"
                        onClick={() => {
                          onOpenChange(false);
                          onQuickNavigate('setoran');
                        }}
                      >
                        Setoran
                      </button>
                    ) : undefined
                  }
                />

                {pinnedEntries.length > 0 && (
                  <section className="cmd-group-card" aria-label="Pintasan Tersemat">
                    <div className="cmd-group-head">
                      <span className="cmd-group-title">
                        <Pin size={14} aria-hidden="true" />
                        <span>Tersemat</span>
                      </span>
                      <span className="cmd-group-count tabular-nums">{pinnedEntries.length}</span>
                    </div>
                    <div className="cmd-group-list">
                      {pinnedEntries.map((entry, idx) => renderEntryRow(entry, idx, true))}
                    </div>
                  </section>
                )}

                {unpinnedEntries.length > 0 && (
                  <section className="cmd-group-card" aria-label="Pintasan Lainnya">
                    <div className="cmd-group-head">
                      <span className="cmd-group-title">
                        <Search size={14} aria-hidden="true" />
                        <span>Pintasan Lainnya</span>
                      </span>
                      <span className="cmd-group-count tabular-nums">{unpinnedEntries.length}</span>
                    </div>
                    <div className="cmd-group-list">
                      {unpinnedEntries.map((entry, idx) =>
                        renderEntryRow(entry, pinnedEntries.length + idx, true),
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
