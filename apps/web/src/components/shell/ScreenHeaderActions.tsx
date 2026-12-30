import { Plus } from 'lucide-react';
import {
  SolarDangerTriangleLinear,
  SolarDownloadMinimalisticLinear,
  SolarRestartLinear,
} from '@/components/icons/SolarFocusIcons';
import {
  SakalaTopbarCompanion,
  type TopbarSakaPointerItem,
} from '@/components/ui/SakalaTopbarCompanion';
import type { ForensicAuditReport } from '@/domain/forensic-audit';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem, SampleStats, Screen, SyncStatusState } from '@/screens/appShared';

export interface ScreenHeaderActionsProps {
  currentScreen: Screen;
  catalogList: ProductItem[];
  activeCatalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  forensicReport: ForensicAuditReport;
  stockCounts: Record<string, number | null>;
  checkedTodayIds: Set<string>;
  sampleStats: SampleStats;
  syncStatus: SyncStatusState;
  hasRecordedStock: (productId: string) => boolean;
  onNavigate: (screen: Screen) => void;
  onSetStokTab: (tab: 'CEK' | 'KATALOG') => void;
  onSetShowTutupKoreksiInLaporan: (open: boolean) => void;
  onOpenAddProduct: () => void;
  onOpenDamageSheet: () => void;
  onOpenBiayaSheet: () => void;
  onOpenExportSheet: (mode: 'laporan' | 'riwayat') => void;
  onManualRefresh: () => void;
  showToast: (msg: string) => void;
}

export function ScreenHeaderActions({
  currentScreen,
  catalogList,
  activeCatalogList,
  storeSummary,
  forensicReport,
  stockCounts,
  checkedTodayIds,
  sampleStats,
  syncStatus,
  hasRecordedStock,
  onNavigate,
  onSetStokTab,
  onSetShowTutupKoreksiInLaporan,
  onOpenAddProduct,
  onOpenDamageSheet,
  onOpenBiayaSheet,
  onOpenExportSheet,
  onManualRefresh,
  showToast,
}: ScreenHeaderActionsProps) {
  if (currentScreen === 'stok') {
    return (
      <div className="stok-header-pills">
        <button
          type="button"
          className="stok-pill-primary"
          onClick={onOpenAddProduct}
          aria-label="Tambah produk baru"
        >
          <Plus size={14} strokeWidth={2.5} />
          <span>Produk</span>
        </button>
        <button
          type="button"
          className="stok-pill-danger"
          onClick={() => {
            if (catalogList.length === 0) {
              showToast('Tambahkan barang dulu lewat tombol + Produk.');
              return;
            }
            onOpenDamageSheet();
          }}
          aria-label="Catat barang rusak"
        >
          <SolarDangerTriangleLinear size={16} />
          <span>Rusak</span>
        </button>
      </div>
    );
  }

  if (currentScreen === 'biaya') {
    const pointers: TopbarSakaPointerItem[] = [
      {
        id: 'biaya-catat',
        label: 'Catat biaya atau diskon',
        detail: 'Pilih uang dari Laci Kas atau Setoran Mitra.',
        tone: 'ready',
        ctaLabel: 'Catat',
        onSelect: onOpenBiayaSheet,
      },
      {
        id: 'setoran-mitra',
        label:
          storeSummary.remainingDeposit > 0
            ? `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`
            : 'Cek Setoran & Tutup Kas',
        detail: 'Biaya laci langsung ngurangin uang setoran.',
        tone: storeSummary.remainingDeposit > 0 ? 'warning' : 'ok',
        ctaLabel: 'Setoran',
        onSelect: () => onNavigate('setoran'),
      },
      {
        id: 'biaya-laporan',
        label: 'Cek pengaruh ke laba',
        detail: 'Lihat ringkasan biaya dan untung di Laporan.',
        tone: 'neutral',
        ctaLabel: 'Laporan',
        onSelect: () => onNavigate('laporan'),
      },
    ];

    return (
      <SakalaTopbarCompanion
        context="biaya"
        mood={!syncStatus.isOnline ? 'sad' : storeSummary.remainingDeposit > 0 ? 'curious' : 'idle'}
        emote={!syncStatus.isOnline ? 'tear' : storeSummary.remainingDeposit > 0 ? 'question' : 'none'}
        headline="Info Biaya"
        hasAttention={!syncStatus.isOnline}
        statusTone={!syncStatus.isOnline ? 'warning' : storeSummary.remainingDeposit > 0 ? 'ready' : 'clear'}
        tips={[
          'Catat uang keluar kecil di sini biar laci nggak selisih.',
          'Diskon kasir juga masuk sini biar untungnya pas.',
        ]}
        pointers={pointers}
        ariaLabel="Tanya SAKA soal Biaya"
      />
    );
  }

  if (currentScreen === 'laporan') {
    const needStokCount = activeCatalogList.filter((p) => {
      const avail = storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0;
      return hasRecordedStock(p.id) && avail > 0 && stockCounts[p.id] == null && !checkedTodayIds.has(p.id);
    }).length;
    const needsReviewLaporan = storeSummary.depositCertainty !== 'PASTI';
    const laporanNeedsCheck = needsReviewLaporan || needStokCount > 0;
    const hasDepositDue = storeSummary.remainingDeposit > 0;
    const auditCount = forensicReport.findings.length;
    const unknownCostCount = activeCatalogList.filter(
      (p) =>
        (storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0 &&
        (storeSummary.stockByProduct.get(p.id)?.latestUnitCost ?? null) === null
    ).length;

    const pointers: TopbarSakaPointerItem[] = [];
    if (!syncStatus.isOnline) {
      pointers.push({
        id: 'offline-sync',
        label: 'Sinyal lagi putus',
        detail: 'Muat ulang pas internet nyambung lagi ya.',
        tone: 'warning',
        ctaLabel: 'Muat Ulang',
        onSelect: onManualRefresh,
      });
    }
    if (laporanNeedsCheck) {
      pointers.push({
        id: 'cek-stok',
        label: needStokCount > 0 ? `${needStokCount} barang belum dicek` : 'Penjualan masih kira-kira',
        detail: 'Hitung fisik di rak biar angka pasti.',
        tone: 'warning',
        ctaLabel: 'Cek Stok',
        onSelect: () => {
          onSetStokTab('CEK');
          onNavigate('stok');
        },
      });
    }
    if (hasDepositDue) {
      pointers.push({
        id: 'setoran-siap',
        label: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`,
        detail: 'Cocokkan uang laci di menu Setoran.',
        tone: 'ready',
        ctaLabel: 'Setoran',
        onSelect: () => onNavigate('setoran'),
      });
    }
    if (auditCount > 0 || unknownCostCount > 0) {
      pointers.push({
        id: 'audit-modal',
        label: auditCount > 0 ? `${auditCount} catatan perlu dicek` : `${unknownCostCount} barang belum ada modal`,
        detail: auditCount > 0 ? 'Buka Tutup & Koreksi buat periksa lagi.' : 'Isi harga modal lewat Belanja biar untung pas.',
        tone: 'warning',
        ctaLabel: 'Periksa',
        onSelect: () => {
          if (auditCount > 0) {
            onSetShowTutupKoreksiInLaporan(true);
          } else {
            onSetStokTab('KATALOG');
            onNavigate('stok');
          }
        },
      });
    }
    if (pointers.length === 0) {
      pointers.push({
        id: 'laporan-rapi',
        label: 'Semua catatan klop',
        detail: 'Stok dan setoran periode ini sudah beres.',
        tone: 'ok',
        ctaLabel: 'Riwayat',
        onSelect: () => onNavigate('riwayat'),
      });
    }

    const tips = [
      !syncStatus.isOnline
        ? 'Lagi offline nih. Muat ulang pas sinyal aman ya.'
        : laporanNeedsCheck
        ? needStokCount > 0
          ? `Ada ${needStokCount} barang belum dicek nih, yuk cek dulu.`
          : 'Angka penjualan masih kira-kira, cek stok dulu ya.'
        : hasDepositDue
        ? `Stok aman! Tinggal setor Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)}.`
        : 'Semua udah klop, tinggal simpan PDF atau Excel.',
      'Mau ubah catatan lama atau tutup hari? Cek Tutup & Koreksi.',
    ];

    const hasWarning = !syncStatus.isOnline || laporanNeedsCheck || auditCount > 0;
    const statusTone = hasWarning ? 'warning' : hasDepositDue ? 'ready' : 'clear';

    return (
      <div className="screen-header-actions">
        <SakalaTopbarCompanion
          context="laporan"
          mood={
            !syncStatus.isOnline
              ? 'sad'
              : auditCount > 0
              ? 'angry'
              : laporanNeedsCheck
              ? 'surprised'
              : hasDepositDue
              ? 'curious'
              : 'celebrate'
          }
          emote={
            !syncStatus.isOnline
              ? 'tear'
              : auditCount > 0
              ? 'steam'
              : laporanNeedsCheck
              ? 'exclaim'
              : hasDepositDue
              ? 'question'
              : 'heart'
          }
          headline="Info Laporan"
          hasAttention={hasWarning || hasDepositDue}
          statusTone={statusTone}
          tips={tips}
          pointers={pointers}
          ariaLabel="Tanya SAKA soal Laporan"
        />
        <button
          type="button"
          className="btn btn-paper header-action-pill"
          onClick={() => onOpenExportSheet('laporan')}
          aria-label="Ekspor laporan PDF atau Excel"
        >
          <SolarDownloadMinimalisticLinear size={16} />
          <span>PDF / Excel</span>
        </button>
      </div>
    );
  }

  if (currentScreen === 'riwayat') {
    const auditCount = forensicReport.findings.length;
    const pointers: TopbarSakaPointerItem[] = [];
    if (auditCount > 0) {
      pointers.push({
        id: 'audit-riwayat',
        label: `${auditCount} catatan perlu dicek`,
        detail: 'Buka Tutup & Koreksi di Laporan buat lihat selisih.',
        tone: 'warning',
        ctaLabel: 'Periksa',
        onSelect: () => {
          onSetShowTutupKoreksiInLaporan(true);
          onNavigate('laporan');
        },
      });
    }
    pointers.push({
      id: 'ekspor-riwayat',
      label: 'Simpan arsip PDF / Excel',
      detail: 'Enak buat pegangan tutup shift atau arsip.',
      tone: 'ok',
      ctaLabel: 'Simpan',
      onSelect: () => onOpenExportSheet('riwayat'),
    });

    return (
      <div className="screen-header-actions">
        <SakalaTopbarCompanion
          context="riwayat"
          mood={!syncStatus.isOnline ? 'sad' : auditCount > 0 ? 'surprised' : 'curious'}
          emote={!syncStatus.isOnline ? 'tear' : auditCount > 0 ? 'exclaim' : 'question'}
          headline="Info Riwayat"
          hasAttention={auditCount > 0 || !syncStatus.isOnline}
          statusTone={!syncStatus.isOnline || auditCount > 0 ? 'warning' : 'clear'}
          tips={[
            'Ketuk siklus atau pilih tanggal buat cek urutannya.',
            'Salah catat? Batalin aja, jejak kas tetap rapi.',
          ]}
          pointers={pointers}
          ariaLabel="Tanya SAKA soal Riwayat"
        />
        <button
          type="button"
          className="btn btn-paper header-action-pill"
          onClick={() => onOpenExportSheet('riwayat')}
          aria-label="Ekspor riwayat PDF atau Excel"
        >
          <SolarDownloadMinimalisticLinear size={16} />
          <span>PDF / Excel</span>
        </button>
      </div>
    );
  }

  if (currentScreen === 'barang') {
    return (
      <button
        type="button"
        className="btn btn-primary header-action-pill"
        style={{ width: 'auto' }}
        onClick={onOpenAddProduct}
      >
        <Plus size={14} />
        <span>Produk Baru</span>
      </button>
    );
  }

  if (currentScreen === 'lainnya') {
    const needStokCount = activeCatalogList.filter((p) => {
      const avail = storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0;
      return hasRecordedStock(p.id) && avail > 0 && stockCounts[p.id] == null && !checkedTodayIds.has(p.id);
    }).length;
    const needsReviewKelola = storeSummary.depositCertainty !== 'PASTI';
    const kelolaNeedsCheck = needsReviewKelola || needStokCount > 0;
    const hasDepositDue = storeSummary.remainingDeposit > 0;
    const pointers: TopbarSakaPointerItem[] = [];

    if (!syncStatus.isOnline) {
      pointers.push({
        id: 'offline-sync',
        label: 'Sinyal lagi putus',
        detail: 'Coba muat ulang pas internet nyambung lagi.',
        tone: 'warning',
        ctaLabel: 'Muat Ulang',
        onSelect: onManualRefresh,
      });
    }
    if (kelolaNeedsCheck) {
      pointers.push({
        id: 'cek-stok',
        label: needStokCount > 0 ? `${needStokCount} barang belum dicek` : 'Stok perlu dicek',
        detail: 'Hitung sisa rak biar setoran langsung pas.',
        tone: 'warning',
        ctaLabel: 'Cek Stok',
        onSelect: () => {
          onSetStokTab('CEK');
          onNavigate('stok');
        },
      });
    }
    if (hasDepositDue) {
      pointers.push({
        id: 'setoran-mitra',
        label: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`,
        detail: 'Cocokkan uang laci di Setoran & Tutup Kas.',
        tone: 'ready',
        ctaLabel: 'Setoran',
        onSelect: () => onNavigate('setoran'),
      });
    }
    if (sampleStats.count > 0) {
      pointers.push({
        id: 'contoh-aktif',
        label: `${sampleStats.count} data contoh masih aktif`,
        detail: 'Bisa dihapus di Pengaturan sebelum pakai beneran.',
        tone: 'neutral',
        ctaLabel: 'Pengaturan',
        onSelect: () => onNavigate('pengaturan'),
      });
    }
    if (pointers.length === 0) {
      pointers.push({
        id: 'audit-aman',
        label: 'Semua alur toko beres',
        detail: 'Cek Riwayat atau atur tema di Pengaturan.',
        tone: 'ok',
        ctaLabel: 'Riwayat',
        onSelect: () => onNavigate('riwayat'),
      });
    }

    const tips = [
      !syncStatus.isOnline
        ? 'Sinyal lagi putus nih, muat ulang sebentar lagi ya.'
        : kelolaNeedsCheck
        ? needStokCount > 0
          ? `Ada ${needStokCount} barang belum dicek, cek sebelum tutup ya.`
          : 'Masih ada stok belum dihitung, cek dulu yuk.'
        : hasDepositDue
        ? 'Stok beres, tinggal setoran kas hari ini.'
        : 'Toko aman. Tinggal catat seperti biasa.',
      'Alurnya simpel: Belanja → Cek Stok → Setoran.',
    ];

    const hasWarning = !syncStatus.isOnline || kelolaNeedsCheck;
    const statusTone = hasWarning ? 'warning' : hasDepositDue ? 'ready' : 'clear';

    return (
      <div className="screen-header-actions">
        <SakalaTopbarCompanion
          context="kelola"
          mood={!syncStatus.isOnline ? 'sad' : kelolaNeedsCheck ? 'surprised' : hasDepositDue ? 'curious' : 'celebrate'}
          emote={!syncStatus.isOnline ? 'tear' : kelolaNeedsCheck ? 'exclaim' : hasDepositDue ? 'question' : 'sparkle'}
          headline="Info Kelola"
          hasAttention={hasWarning || hasDepositDue}
          statusTone={statusTone}
          tips={tips}
          pointers={pointers}
          ariaLabel="Tanya SAKA soal Kelola"
        />
        <button
          type="button"
          className="kelola-sync-btn"
          aria-label="Perbarui data toko"
          onClick={onManualRefresh}
          disabled={syncStatus.isSyncing}
        >
          <SolarRestartLinear size={18} className={syncStatus.isSyncing ? 'is-spinning' : ''} />
        </button>
      </div>
    );
  }

  return null;
}
