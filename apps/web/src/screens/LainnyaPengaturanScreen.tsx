import { Suspense } from 'react';
import {
  AlertTriangle,
  Boxes,
  ChevronRight,
  Database,
  History,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { TransactionDiagnostic } from '@/api/transactionDiagnostics';
import { InteractiveDeleteIcon } from '@/components/icons/SolarIcons';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import type { ProductItem, SampleStats, Screen, SyncStatusState } from './appShared';

const ThemeSelectorPanel = lazyWithRetry(() =>
  import('@/components/ui/ThemeSelectorPanel').then((m) => ({ default: m.ThemeSelectorPanel }))
);
const PWAInstallButton = lazyWithRetry(() =>
  import('@/components/PWAInstallButton').then((m) => ({ default: m.PWAInstallButton }))
);

export interface LainnyaScreenProps {
  catalogList: ProductItem[];
  syncStatus: SyncStatusState;
  sampleStats: SampleStats;
  theme: BentoThemeId;
  setTheme: (theme: BentoThemeId) => void;
  setStokTab: (tab: 'KATALOG' | 'CEK') => void;
  navigateToScreen: (screen: Screen) => void;
  openCatatSheet: (mode: CatatSheetMode) => void;
  showToast: (msg: string) => void;
}

export function LainnyaScreen({
  catalogList,
  syncStatus,
  sampleStats,
  theme,
  setTheme,
  setStokTab,
  navigateToScreen,
  openCatatSheet,
  showToast,
}: LainnyaScreenProps) {
  const activeCatalogCount = catalogList.filter((p) => p.active !== false).length;
  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="kelola-profile-card bento-card">
        <div className="kelola-profile-left">
          <div className="home-greeting-avatar" aria-hidden="true">
            <SakalaMonogramMark size={44} />
          </div>
          <div className="kelola-profile-copy">
            <strong className="kelola-profile-title">Toko Sakala</strong>
            <span className="kelola-profile-sub">
              {activeCatalogCount} produk · {syncStatus.isOnline ? 'Online' : 'Offline'}
              {sampleStats.count > 0 ? ` · ${sampleStats.count} contoh aktif` : ''}
            </span>
          </div>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <span className={`settings-status-dot ${syncStatus.isOnline ? 'ok' : 'idle'}`} />
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
            Operasional
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => {
            setStokTab('KATALOG');
            navigateToScreen('stok');
          }}
        >
          <div className="kelola-icon-plate tone-3"><Boxes size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Menu, Kemasan &amp; HPP</span>
            <span className="menu-inset-meta">{activeCatalogCount} produk · harga jual, modal kemasan &amp; margin</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => navigateToScreen('setoran')}
        >
          <div className="kelola-icon-plate tone-1"><Wallet size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Setoran &amp; Tutup Kas</span>
            <span className="menu-inset-meta">Rekonsiliasi laci &amp; serah terima kasir</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => navigateToScreen('biaya')}
        >
          <div className="kelola-icon-plate tone-2"><Receipt size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Biaya Rutin &amp; Pemasukan</span>
            <span className="menu-inset-meta">Listrik, gas, perlengkapan &amp; jasa seduh</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => {
            if (activeCatalogCount === 0) {
              showToast('Tambahkan barang dulu lewat katalog produk.');
              return;
            }
            openCatatSheet('RUSAK');
          }}
        >
          <div className="kelola-icon-plate tone-2"><AlertTriangle size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Catat Barang Rusak</span>
            <span className="menu-inset-meta">Kedaluwarsa, pecah &amp; susut modal</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => navigateToScreen('riwayat')}
        >
          <div className="kelola-icon-plate tone-4"><History size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Koreksi &amp; Audit Ledger</span>
            <span className="menu-inset-meta">Arsip belanja, stok, setoran &amp; koreksi</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row"
          onClick={() => navigateToScreen('pengaturan')}
        >
          <div className="kelola-icon-plate tone-1"><Settings size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Pengaturan</span>
            <span className="menu-inset-meta">Tema Luxury Bento, keamanan akses &amp; data contoh</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>
      </div>

      <div>
        <div className="settings-section-label">
          <span>Tampilan</span>
          <span style={{ fontSize: '12px', fontWeight: 600, textTransform: 'none', letterSpacing: 0 }}>
            4 Tema Luxury Bento
          </span>
        </div>
        <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
          <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
        </Suspense>
      </div>
    </div>
  );
}

export interface PengaturanScreenProps {
  theme: BentoThemeId;
  setTheme: (theme: BentoThemeId) => void;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  lastTransactionDiagnostic: TransactionDiagnostic | null;
  sampleStats: SampleStats;
  handleOwnerLogout: () => void;
  handleLoadSampleData: () => void;
  setShowDeleteSampleModal: (open: boolean) => void;
}

export function PengaturanScreen({
  theme,
  setTheme,
  serverDataLoaded,
  syncStatus,
  lastTransactionDiagnostic,
  sampleStats,
  handleOwnerLogout,
  handleLoadSampleData,
  setShowDeleteSampleModal,
}: PengaturanScreenProps) {
  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div>
        <div className="settings-section-label">
          <span>Tampilan &amp; Aplikasi</span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div style={{ padding: '14px 16px' }}>
            <div style={{ marginBottom: '10px' }}>
              <span className="menu-inset-title" style={{ display: 'block' }}>Tema Luxury Bento</span>
              <span className="menu-inset-meta">Pilih 4 suasana warna toko secara langsung</span>
            </div>
            <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
              <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
            </Suspense>
          </div>

          <div className="settings-row-item" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div className="menu-inset-text" style={{ minWidth: '180px' }}>
              <span className="menu-inset-title">Aplikasi Layar Utama (PWA)</span>
              <span className="menu-inset-meta">Buka penuh seperti aplikasi native tanpa bar browser</span>
            </div>
            <Suspense
              fallback={
                <div
                  className="bento-skeleton-pill"
                  style={{ width: '132px', height: '44px' }}
                  aria-hidden="true"
                />
              }
            >
              <PWAInstallButton />
            </Suspense>
          </div>
        </div>
      </div>

      <div>
        <div className="settings-section-label">
          <span>Status Data</span>
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>
            {syncStatus.isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div className="menu-inset-icon emerald"><Database size={18} /></div>
            <div className="menu-inset-text">
              <span className="menu-inset-title">Data toko</span>
              <span className="menu-inset-meta">
                {!syncStatus.isOnline
                  ? 'Koneksi terputus · transaksi belum dapat disimpan'
                  : serverDataLoaded
                  ? 'Siap digunakan · data toko berhasil dimuat'
                  : syncStatus.isSyncing
                  ? 'Menghubungkan dan memuat data...'
                  : syncStatus.lastError
                  ? 'Data belum dapat dimuat · coba lagi'
                  : 'Menunggu koneksi data'}
              </span>
            </div>
          </div>
          <div style={{ padding: '12px 16px', fontSize: '12px', lineHeight: 1.5, color: 'var(--muted)' }}>
            {serverDataLoaded
              ? 'Semua perubahan disimpan online dan langsung terverifikasi.'
              : 'Memerlukan koneksi internet untuk mencatat transaksi.'}
          </div>
        </div>
      </div>

      <section aria-labelledby="transaction-diagnostic-title">
        <div className="settings-section-label">
          <span id="transaction-diagnostic-title">Status Simpan Terakhir</span>
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>
            {lastTransactionDiagnostic ? 'Terakhir diperbarui' : 'Belum ada data'}
          </span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0, padding: '12px 16px' }}>
          {lastTransactionDiagnostic ? (
            <div style={{ display: 'grid', gap: '7px', fontSize: '12px' }}>
              <strong>
                {lastTransactionDiagnostic.outcome === 'SAVED' ||
                lastTransactionDiagnostic.outcome === 'RECOVERY_COMMITTED'
                  ? 'Tersimpan dan terverifikasi'
                  : lastTransactionDiagnostic.outcome === 'IN_PROGRESS'
                  ? 'Sedang diperiksa'
                  : lastTransactionDiagnostic.outcome === 'BLOCKED'
                  ? 'Tidak dikirim'
                  : lastTransactionDiagnostic.outcome === 'CONFLICT'
                  ? 'Perlu memuat data terbaru'
                  : lastTransactionDiagnostic.outcome === 'NOT_SAVED' ||
                    lastTransactionDiagnostic.outcome === 'RECOVERY_NOT_COMMITTED'
                  ? 'Belum tersimpan'
                  : 'Perlu pemeriksaan'}
              </strong>
              <span style={{ color: 'var(--muted)' }}>{lastTransactionDiagnostic.stage}</span>
              <span>{lastTransactionDiagnostic.summary}</span>
              <details className="diag-details">
                <summary>Lihat detail sambungan</summary>
                <div className="diag-details-grid">
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Waktu proses</span><strong>{lastTransactionDiagnostic.durationMs} ms</strong></div>
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Jumlah catatan</span><strong>{lastTransactionDiagnostic.eventCount}</strong></div>
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Catatan sebelumnya</span><strong>{lastTransactionDiagnostic.expectedLastSeq ?? 'Kosong'}</strong></div>
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Catatan server</span><strong>{lastTransactionDiagnostic.observedLastSeq ?? 'Kosong'}</strong></div>
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Status server</span><strong>{lastTransactionDiagnostic.httpStatus ?? 'Kosong'}</strong></div>
                  <div><span style={{ color: 'var(--muted)', display: 'block' }}>Kode gangguan</span><strong>{lastTransactionDiagnostic.errorCode ?? 'Kosong'}</strong></div>
                </div>
              </details>
              <span style={{ color: 'var(--muted)' }}>
                Hanya menyimpan status koneksi sesi ini, tanpa data transaksi atau kata sandi.
              </span>
            </div>
          ) : (
            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
              Belum ada simpan transaksi pada sesi ini.
            </p>
          )}
        </div>
      </section>

      <div>
        <div className="settings-section-label"><span>Keamanan Akses</span></div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div className="menu-inset-icon dark"><ShieldCheck size={18} /></div>
            <div className="menu-inset-text">
              <span className="menu-inset-title">Sesi pemilik aktif</span>
              <span className="menu-inset-meta">Sesi berakhir otomatis setelah masa berlaku keamanan habis</span>
            </div>
            <button
              type="button"
              className="btn btn-paper"
              onClick={handleOwnerLogout}
              disabled={!syncStatus.isOnline}
              style={{
                minHeight: '44px',
                fontSize: '12px',
                padding: '6px 12px',
                color: 'var(--red)',
                borderColor: 'rgba(190, 18, 60, 0.35)',
              }}
            >
              Keluar
            </button>
          </div>
        </div>
      </div>

      <div>
        <div className="settings-section-label">
          <span>Data Contoh Simulasi</span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
              <div className="menu-inset-icon dark">
                <Package size={18} />
              </div>
              <div className="menu-inset-text">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className={`settings-status-dot ${sampleStats.count > 0 ? 'warn' : 'idle'}`} />
                  <span className="menu-inset-title">Simulasi Toko 1 Minggu</span>
                </div>
                <span className="menu-inset-meta">
                  {sampleStats.count > 0
                    ? `${sampleStats.count} rekaman (${sampleStats.products} barang · ${sampleStats.transactions} transaksi)`
                    : 'Belum dimuat · aman dicoba kapan saja'}
                </span>
              </div>
            </div>
          </div>
          <div className="settings-action-strip">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleLoadSampleData}
              disabled={!serverDataLoaded || !syncStatus.isOnline}
              style={{
                flex: 1,
                minHeight: '44px',
                fontSize: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Database size={15} />
              <span>Muat data contoh</span>
            </button>
            <button
              type="button"
              className="btn btn-paper"
              onClick={() => setShowDeleteSampleModal(true)}
              disabled={sampleStats.count === 0 || !serverDataLoaded || !syncStatus.isOnline}
              style={{
                flex: 1,
                minHeight: '44px',
                fontSize: '12px',
                color: sampleStats.count > 0 ? 'var(--red)' : 'var(--muted)',
                borderColor: sampleStats.count > 0 ? 'rgba(190, 18, 60, 0.35)' : 'var(--line)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <InteractiveDeleteIcon size={15} />
              <span>Hapus semua contoh</span>
            </button>
          </div>
        </div>
      </div>

      <div className="pro-hint-bar" style={{ justifyContent: 'center', padding: '2px 8px 4px' }}>
        <ShieldCheck size={14} color="var(--cta-accent)" />
        <span>Sesi pemilik terlindungi · Data toko tersimpan terpusat</span>
      </div>
    </div>
  );
}
