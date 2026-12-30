import { Plus } from 'lucide-react';
import {
  SolarBillListLinear,
  SolarBoxMinimalisticLinear,
  SolarChart2Linear,
  SolarHistoryLinear,
  SolarHome2Linear,
  SolarWalletMoneyLinear,
  SolarWidget5Linear,
} from '@/components/icons/SolarFocusIcons';
import { SakalaBrandLogo } from '@/components/ui/SakalaBrandLogo';
import type { Screen, SyncStatusState } from '@/screens/appShared';

export interface DesktopNavRailProps {
  currentScreen: Screen;
  onNavigate: (nextScreen: Screen) => void;
  syncStatus: SyncStatusState;
  serverDataLoaded: boolean;
}

export function DesktopNavRail({
  currentScreen,
  onNavigate,
  syncStatus,
  serverDataLoaded,
}: DesktopNavRailProps) {
  return (
    <aside className="desktop-rail" aria-label="Navigasi Desktop">
      <div className="rail-brand">
        <SakalaBrandLogo variant="horizontal" size="sm" subtitle="TOKO MODE" />
      </div>

      <nav className="rail-nav">
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'beranda' ? 'active' : ''}`}
          aria-current={currentScreen === 'beranda' ? 'page' : undefined}
          onClick={() => onNavigate('beranda')}
        >
          <SolarHome2Linear size={18} />
          <span>Beranda</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'catat' ? 'active' : ''}`}
          aria-current={currentScreen === 'catat' ? 'page' : undefined}
          onClick={() => onNavigate('catat')}
        >
          <Plus size={18} />
          <span>Catat</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'stok' ? 'active' : ''}`}
          aria-current={currentScreen === 'stok' ? 'page' : undefined}
          onClick={() => onNavigate('stok')}
        >
          <SolarBoxMinimalisticLinear size={18} />
          <span>Stok &amp; Katalog</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'setoran' ? 'active' : ''}`}
          aria-current={currentScreen === 'setoran' ? 'page' : undefined}
          onClick={() => onNavigate('setoran')}
        >
          <SolarWalletMoneyLinear size={18} />
          <span>Setoran Mitra</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'biaya' ? 'active' : ''}`}
          aria-current={currentScreen === 'biaya' ? 'page' : undefined}
          onClick={() => onNavigate('biaya')}
        >
          <SolarBillListLinear size={18} />
          <span>Biaya Toko</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'laporan' ? 'active' : ''}`}
          aria-current={currentScreen === 'laporan' ? 'page' : undefined}
          onClick={() => onNavigate('laporan')}
        >
          <SolarChart2Linear size={18} />
          <span>Laporan</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'riwayat' ? 'active' : ''}`}
          aria-current={currentScreen === 'riwayat' ? 'page' : undefined}
          onClick={() => onNavigate('riwayat')}
        >
          <SolarHistoryLinear size={18} />
          <span>Riwayat</span>
        </button>
        <button
          type="button"
          className={`rail-nav-btn ${currentScreen === 'lainnya' ? 'active' : ''}`}
          aria-current={currentScreen === 'lainnya' ? 'page' : undefined}
          onClick={() => onNavigate('lainnya')}
        >
          <SolarWidget5Linear size={18} />
          <span>Kelola</span>
        </button>
      </nav>

      <div className="rail-footer">
        <strong>Status data</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
          <span
            style={{
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background:
                !syncStatus.isOnline || syncStatus.lastError
                  ? 'var(--red)'
                  : syncStatus.isSyncing
                  ? 'var(--cta-accent)'
                  : serverDataLoaded
                  ? 'var(--green)'
                  : 'var(--amber)',
            }}
          />
          <span style={{ fontSize: '12px', fontWeight: 600 }}>
            {!syncStatus.isOnline
              ? 'Koneksi terputus'
              : syncStatus.lastError
              ? 'Perlu coba lagi'
              : syncStatus.isSyncing
              ? 'Menyimpan perubahan...'
              : serverDataLoaded
              ? 'Data siap digunakan'
              : 'Memuat data...'}
          </span>
        </div>
      </div>
    </aside>
  );
}
