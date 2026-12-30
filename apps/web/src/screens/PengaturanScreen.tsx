import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { InteractiveDeleteIcon } from '@/components/icons/SolarIcons';
import {
  SolarBoxBoldDuotone,
  SolarDatabaseBoldDuotone,
  SolarShieldCheckBoldDuotone,
  SolarShieldCheckLinear,
} from '@/components/icons/SolarFocusIcons';
import type { TransactionDiagnostic } from '@/api/transactionDiagnostics';
import type { SampleStats, SyncStatusState } from '@/screens/appShared';

const ThemeSelectorPanel = lazyWithRetry(() =>
  import('@/components/ui/ThemeSelectorPanel').then((m) => ({ default: m.ThemeSelectorPanel }))
);
const PWAInstallButton = lazyWithRetry(() =>
  import('@/components/PWAInstallButton').then((m) => ({ default: m.PWAInstallButton }))
);

export interface PengaturanScreenProps {
  theme: BentoThemeId;
  onSelectTheme: (nextTheme: BentoThemeId) => void;
  syncStatus: SyncStatusState;
  serverDataLoaded: boolean;
  lastTransactionDiagnostic: TransactionDiagnostic | null;
  sampleStats: SampleStats;
  onOwnerLogout: () => void;
  onLoadSampleData: () => void;
  onOpenDeleteSampleModal: () => void;
  onManualRefresh: () => void;
}

export function PengaturanScreen({
  theme,
  onSelectTheme,
  syncStatus,
  serverDataLoaded,
  lastTransactionDiagnostic,
  sampleStats,
  onOwnerLogout,
  onLoadSampleData,
  onOpenDeleteSampleModal,
  onManualRefresh,
}: PengaturanScreenProps) {
  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* SEKSI 1: TAMPILAN & APLIKASI */}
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
            <Suspense fallback={<BentoCardSkeleton minHeight={120} lines={3} />}>
              <ThemeSelectorPanel activeTheme={theme} onSelectTheme={onSelectTheme} />
            </Suspense>
          </div>

          <div className="settings-row-item" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div className="menu-inset-text" style={{ minWidth: '180px' }}>
              <span className="menu-inset-title">Aplikasi Layar Utama (PWA)</span>
              <span className="menu-inset-meta">Buka penuh seperti aplikasi native tanpa bar browser</span>
            </div>
            <Suspense fallback={null}>
              <PWAInstallButton />
            </Suspense>
          </div>
        </div>
      </div>

      {/* SEKSI 2: STATUS DATA TOKO */}
      <div>
        <div className="settings-section-label">
          <span>Status Data</span>
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>
            {syncStatus.isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div className="menu-inset-icon emerald"><SolarDatabaseBoldDuotone size={22} /></div>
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

      {/* SEKSI 3: STATUS SIMPAN TERAKHIR */}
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
                {lastTransactionDiagnostic.outcome === 'SAVED' || lastTransactionDiagnostic.outcome === 'RECOVERY_COMMITTED'
                  ? 'Tersimpan dan terverifikasi'
                  : lastTransactionDiagnostic.outcome === 'IN_PROGRESS'
                  ? 'Sedang diperiksa'
                  : lastTransactionDiagnostic.outcome === 'BLOCKED'
                  ? 'Tidak dikirim'
                  : lastTransactionDiagnostic.outcome === 'CONFLICT'
                  ? 'Perlu memuat data terbaru'
                  : lastTransactionDiagnostic.outcome === 'NOT_SAVED' || lastTransactionDiagnostic.outcome === 'RECOVERY_NOT_COMMITTED'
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

      {/* SEKSI 4: KEAMANAN AKSES */}
      <div>
        <div className="settings-section-label"><span>Keamanan Akses</span></div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div className="menu-inset-icon dark"><SolarShieldCheckBoldDuotone size={22} /></div>
            <div className="menu-inset-text">
              <span className="menu-inset-title">Sesi pemilik aktif</span>
              <span className="menu-inset-meta">Sesi berakhir otomatis setelah masa berlaku keamanan habis</span>
            </div>
            <button
              type="button"
              className="btn btn-paper"
              onClick={onOwnerLogout}
              disabled={!syncStatus.isOnline}
              style={{ minHeight: '44px', fontSize: '12px', padding: '6px 12px', color: 'var(--red)', borderColor: 'rgba(190, 18, 60, 0.35)' }}
            >
              Keluar
            </button>
          </div>
        </div>
      </div>

      {/* SEKSI 4: DATA CONTOH & PRIVASI */}
      <div>
        <div className="settings-section-label">
          <span>Data Contoh Simulasi</span>
        </div>
        <div className="menu-inset-group" style={{ marginBottom: 0 }}>
          <div className="settings-row-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
              <div className="menu-inset-icon dark">
                <SolarBoxBoldDuotone size={22} />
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
              onClick={onLoadSampleData}
              disabled={!serverDataLoaded || !syncStatus.isOnline}
              style={{ flex: 1, minHeight: '44px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <SolarDatabaseBoldDuotone size={16} />
              <span>Muat data contoh</span>
            </button>
            <button
              type="button"
              className="btn btn-paper"
              onClick={onOpenDeleteSampleModal}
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

      {!syncStatus.isOnline && (
        <SakalaCompanionSpot
          variant="strip"
          mood="calm"
          tone="warning"
          size={48}
          kicker="SAKA · Offline"
          tips={[
            'Sinyal lagi putus nih, coba lagi pelan-pelan ya.',
            'Tenang, catatan yang udah masuk aman.',
          ]}
          action={
            <button
              type="button"
              className="sakala-companion-strip-btn"
              onClick={onManualRefresh}
              disabled={syncStatus.isSyncing}
            >
              {syncStatus.isSyncing ? 'Mencoba...' : 'Coba Lagi'}
            </button>
          }
        />
      )}

      <div className="pro-hint-bar" style={{ justifyContent: 'center', padding: '2px 8px 4px' }}>
        <SolarShieldCheckLinear size={16} strokeWidth={1.9} style={{ color: 'var(--cta-accent)', flexShrink: 0 }} />
        <span>Sesi pemilik terlindungi · Data toko tersimpan terpusat</span>
      </div>
      <p className="sakala-prose-note" style={{ textAlign: 'center', fontSize: '12px', marginTop: '2px' }}>
        Ikon fokus: Solar Icons oleh 480 Design (CC BY 4.0) · stroke disesuaikan
      </p>
    </div>
  );
}
