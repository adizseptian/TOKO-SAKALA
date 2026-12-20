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
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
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
  setStokTab: (tab: 'KATALOG' | 'CEK') => void;
  navigateToScreen: (screen: Screen) => void;
  openCatatSheet: (mode: CatatSheetMode) => void;
  showToast: (msg: string) => void;
}

export function LainnyaScreen({
  catalogList,
  syncStatus,
  sampleStats,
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
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => {
            setStokTab('KATALOG');
            navigateToScreen('stok');
          }}
        >
          <div className="kelola-icon-plate tone-3" data-hover-motion="hop"><Boxes size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Menu, Kemasan &amp; HPP</span>
            <span className="menu-inset-meta">{activeCatalogCount} produk · harga jual, modal kemasan &amp; margin</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => navigateToScreen('setoran')}
        >
          <div className="kelola-icon-plate tone-1" data-hover-motion="hop"><Wallet size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Setoran &amp; Tutup Kas</span>
            <span className="menu-inset-meta">Rekonsiliasi laci &amp; serah terima kasir</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => navigateToScreen('biaya')}
        >
          <div className="kelola-icon-plate tone-2" data-hover-motion="hop"><Receipt size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Biaya Rutin &amp; Pemasukan</span>
            <span className="menu-inset-meta">Listrik, gas, perlengkapan &amp; jasa seduh</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => {
            if (activeCatalogCount === 0) {
              showToast('Tambahkan barang dulu lewat katalog produk.');
              return;
            }
            openCatatSheet('RUSAK');
          }}
        >
          <div className="kelola-icon-plate tone-2" data-hover-motion="hop"><AlertTriangle size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Catat Barang Rusak</span>
            <span className="menu-inset-meta">Kedaluwarsa, pecah &amp; susut modal</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => navigateToScreen('riwayat')}
        >
          <div className="kelola-icon-plate tone-4" data-hover-motion="hop"><History size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Koreksi &amp; Audit Ledger</span>
            <span className="menu-inset-meta">Arsip belanja, stok, setoran &amp; koreksi</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>

        <button
          type="button"
          className="menu-inset-row bento-card kelola-bento-nav-row group"
          onClick={() => navigateToScreen('pengaturan')}
        >
          <div className="kelola-icon-plate tone-1" data-hover-motion="hop"><Settings size={19} /></div>
          <div className="menu-inset-text">
            <span className="menu-inset-title">Pengaturan</span>
            <span className="menu-inset-meta">Tema Luxury Bento, keamanan akses &amp; data contoh</span>
          </div>
          <ChevronRight size={18} className="menu-inset-chevron" />
        </button>
      </div>

      <SakalaCompanionSpot
        variant="hub"
        mood="idle"
        size={58}
        kicker="Kenalan dengan SAKA"
        title="Alur Harian TOKO SAKALA"
        steps={[
          { label: '1. Belanja', detail: 'Catat barang masuk & modal belanja dulu lewat Catat atau nota agar stok dasar akurat.' },
          { label: '2. Cek Stok', detail: 'Hitung sisa fisik di rak di menu Stok — selisihnya otomatis jadi omzet terjual hari itu.' },
          { label: '3. Setoran', detail: 'Cocokkan uang kas & catat Setoran Mitra. Jika COCOK, hari kerja bisa ditutup dengan tenang!' },
        ]}
        tips={[
          'Ketuk langkah 1–3 di bawah atau sapa SAKA untuk ringkasan alur harian.',
          'Dapat bonus 10+1 dari agen? Catat modal Rp 0 agar rata-rata modal otomatis menyesuaikan.',
          'Gunakan tombol Cari cepat di Beranda untuk langsung lompat ke produk atau catatan.',
          'Selisih setoran periode lalu dicatat rapi dan tidak membebani siklus baru.',
        ]}
        mascotAriaLabel="Ketuk SAKA untuk melihat tips kelola toko"
      />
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
    <div className="screen-reveal pengaturan-stack">
      <div>
        <div className="settings-section-label">
          <span>Tampilan &amp; Aplikasi</span>
        </div>
        <div className="menu-inset-group pengaturan-group-flush">
          <div className="pengaturan-theme-pad">
            <div className="pengaturan-theme-head">
              <span className="menu-inset-title pengaturan-block-title">Tema Luxury Bento</span>
              <span className="menu-inset-meta">Pilih 4 suasana warna toko secara langsung</span>
            </div>
            <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
              <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
            </Suspense>
          </div>

          <div className="settings-row-item pengaturan-row-wrap">
            <div className="menu-inset-text pengaturan-row-text-min">
              <span className="menu-inset-title">Aplikasi Layar Utama (PWA)</span>
              <span className="menu-inset-meta">Buka penuh seperti aplikasi native tanpa bar browser</span>
            </div>
            <Suspense
              fallback={
                <div
                  className="bento-skeleton-pill pengaturan-pwa-skel"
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
          <span className="pengaturan-section-sub">
            {syncStatus.isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="menu-inset-group pengaturan-group-flush">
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
          <div className="pengaturan-data-note">
            {serverDataLoaded
              ? 'Semua perubahan disimpan online dan langsung terverifikasi.'
              : 'Memerlukan koneksi internet untuk mencatat transaksi.'}
          </div>
        </div>
      </div>

      <section aria-labelledby="transaction-diagnostic-title">
        <div className="settings-section-label">
          <span id="transaction-diagnostic-title">Status Simpan Terakhir</span>
          <span className="pengaturan-section-sub">
            {lastTransactionDiagnostic ? 'Terakhir diperbarui' : 'Belum ada data'}
          </span>
        </div>
        <div className="menu-inset-group pengaturan-diag-box">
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
        <div className="menu-inset-group pengaturan-group-flush">
          <div className="settings-row-item">
            <div className="menu-inset-icon dark"><ShieldCheck size={18} /></div>
            <div className="menu-inset-text">
              <span className="menu-inset-title">Sesi pemilik aktif</span>
              <span className="menu-inset-meta">Sesi berakhir otomatis setelah masa berlaku keamanan habis</span>
            </div>
            <button
              type="button"
              className="btn btn-paper pengaturan-logout-btn"
              onClick={handleOwnerLogout}
              disabled={!syncStatus.isOnline}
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
        <div className="menu-inset-group pengaturan-group-flush">
          <div className="settings-row-item">
            <div className="pengaturan-sample-lead">
              <div className="menu-inset-icon dark">
                <Package size={18} />
              </div>
              <div className="menu-inset-text">
                <div className="pengaturan-sample-title-row">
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
              className="btn btn-primary pengaturan-sample-btn"
              onClick={handleLoadSampleData}
              disabled={!serverDataLoaded || !syncStatus.isOnline}
            >
              <Database size={15} />
              <span>Muat data contoh</span>
            </button>
            <button
              type="button"
              className={`btn btn-paper pengaturan-sample-btn ${sampleStats.count > 0 ? 'is-danger' : 'is-muted'}`}
              onClick={() => setShowDeleteSampleModal(true)}
              disabled={sampleStats.count === 0 || !serverDataLoaded || !syncStatus.isOnline}
            >
              <InteractiveDeleteIcon size={15} />
              <span>Hapus semua contoh</span>
            </button>
          </div>
        </div>
      </div>

      {!syncStatus.isOnline && (
        <SakalaCompanionSpot
          variant="strip"
          mood="calm"
          tone="warning"
          size={48}
          kicker="SAKA · Mode Offline"
          title="Sinyalnya lagi putus"
          tips={[
            'Sinyalnya lagi putus, kita coba lagi pelan-pelan ya.',
            'Catatan yang sudah tersimpan tetap aman di server.',
          ]}
        />
      )}

      <SakalaCompanionSpot
        variant="hub"
        mood="idle"
        size={58}
        kicker="Kenalan dengan SAKA"
        title="Alur Harian TOKO SAKALA"
        steps={[
          { label: '1. Belanja', detail: 'Catat barang masuk & modal belanja dulu lewat Catat atau nota agar stok dasar akurat.' },
          { label: '2. Cek Stok', detail: 'Hitung sisa fisik di rak di menu Stok — selisihnya otomatis jadi omzet terjual hari itu.' },
          { label: '3. Setoran', detail: 'Cocokkan uang kas & catat Setoran Mitra. Jika COCOK, hari kerja bisa ditutup dengan tenang!' },
        ]}
        tips={[
          'Halo, aku SAKA! Ketuk langkah 1–3 atau sapa aku kapan saja sebagai pengingat alur toko.',
          'Cek sisa fisik dulu sebelum hitung setoran biar angka penjualan selalu pasti.',
          'SAKA hanya pengingat sentuh — pencatatan kasir & laporan tetap langsung oleh kamu.',
        ]}
        mascotAriaLabel="Kenalan dengan SAKA di Pengaturan"
      />

      <div className="pro-hint-bar pengaturan-footer-trust">
        <ShieldCheck size={14} color="var(--cta-accent)" />
        <span>Sesi pemilik terlindungi · Data toko tersimpan terpusat</span>
      </div>
    </div>
  );
}
