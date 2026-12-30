import { preloadResponsiveSheet } from '@/components/ResponsiveSheet';
import { AnimatedBell } from '@/components/ui/animated-icons';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import { SakalaClayMascot } from '@/components/ui/SakalaClayMascot';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { Screen, SyncStatusState } from '@/screens/appShared';
import { parseLocalDateKey } from '@/utils/localDate';
import { scrollToTopSafe } from '@/utils/motion';

export interface HomeGreetingHeaderProps {
  ringkasanPeriod: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  ringkasanAnchorDate: string;
  syncStatus: SyncStatusState;
  storeSummary: StoreFinancialSummary;
  isHeaderScrolled: boolean;
  showCommandPalette: boolean;
  prefersReduced: boolean;
  bellRingKey: number;
  onNavigate: (screen: Screen) => void;
  onOpenCommandPalette: () => void;
  onOpenNotifications: () => void;
}

export function HomeGreetingHeader({
  ringkasanPeriod,
  ringkasanAnchorDate,
  syncStatus,
  storeSummary,
  isHeaderScrolled,
  showCommandPalette,
  prefersReduced,
  bellRingKey,
  onNavigate,
  onOpenCommandPalette,
  onOpenNotifications,
}: HomeGreetingHeaderProps) {
  const hour = new Date().getHours();
  const greetingTime =
    hour < 11
      ? 'Selamat pagi,'
      : hour < 15
      ? 'Selamat siang,'
      : hour < 18
      ? 'Selamat sore,'
      : 'Selamat malam,';
  const periodLabel =
    ringkasanPeriod === 'HARI'
      ? 'Hari'
      : ringkasanPeriod === 'MINGGU'
      ? 'Minggu'
      : ringkasanPeriod === 'BULAN'
      ? 'Bulan'
      : 'Tahun';
  const anchorDateObj = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();
  const shortAnchorDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(anchorDateObj);
  const contextSummary = `Ringkasan · ${periodLabel} (${shortAnchorDate})`;
  const liveStatusLabel = !syncStatus.isOnline
    ? 'Offline'
    : syncStatus.isSyncing
    ? 'Menyinkronkan data toko'
    : syncStatus.lastError
    ? 'Sinkronisasi perlu dicoba ulang'
    : 'Data toko terhubung';
  const liveStatusTone = !syncStatus.isOnline
    ? 'is-offline'
    : syncStatus.isSyncing
    ? 'is-syncing'
    : syncStatus.lastError
    ? 'is-error'
    : 'is-online';

  return (
    <header
      className="home-greeting-bar"
      data-scrolled={isHeaderScrolled ? 'true' : 'false'}
      onClick={(e) => {
        if (!isHeaderScrolled) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input')) return;
        scrollToTopSafe();
      }}
    >
      <div className="home-greeting-left">
        <button
          type="button"
          className="home-greeting-avatar"
          aria-label="Pengaturan dan profil toko"
          onClick={() => onNavigate('pengaturan')}
        >
          <SakalaMonogramMark size={44} />
        </button>
        <div className="home-greeting-copy">
          <div className="home-greeting-sub-slot">
            <span className="home-greeting-sub is-greeting">{greetingTime}</span>
            <span className="home-greeting-sub is-context">{contextSummary}</span>
          </div>
          <div className="home-greeting-name-row">
            <h1 className="home-greeting-name">Toko Sakala</h1>
            <span
              className={`home-live-status-dot ${liveStatusTone}`}
              role="status"
              aria-live="polite"
              title={liveStatusLabel}
            >
              <span className="sr-only">{liveStatusLabel}</span>
            </span>
          </div>
        </div>
      </div>
      <div className="home-greeting-actions">
        <button
          type="button"
          className={`home-search-btn is-saka ${
            !syncStatus.isOnline || syncStatus.lastError
              ? 'is-offline'
              : storeSummary.depositCertainty !== 'PASTI'
              ? 'has-attention'
              : ''
          }`}
          aria-label="Cari cepat bersama SAKA"
          onPointerDown={() => {
            void preloadResponsiveSheet();
          }}
          onClick={() => {
            void preloadResponsiveSheet();
            onOpenCommandPalette();
          }}
        >
          <SakalaClayMascot
            size={32}
            mood={
              !syncStatus.isOnline || syncStatus.lastError
                ? 'calm'
                : storeSummary.depositCertainty !== 'PASTI'
                ? 'nudge'
                : 'curious'
            }
            paused={showCommandPalette}
            reducedMotion={prefersReduced}
          />
          {(!syncStatus.isOnline ||
            syncStatus.lastError ||
            storeSummary.depositCertainty !== 'PASTI' ||
            storeSummary.remainingDeposit > 0) && (
            <span
              className={`home-search-saka-dot ${
                !syncStatus.isOnline || syncStatus.lastError || storeSummary.depositCertainty !== 'PASTI'
                  ? 'is-warning'
                  : 'is-ready'
              }`}
              aria-hidden="true"
            />
          )}
        </button>
        <button
          type="button"
          className="home-bell-btn"
          aria-label="Pengingat dan status kas"
          onClick={onOpenNotifications}
        >
          <AnimatedBell hasAlert={storeSummary.remainingDeposit > 0} ringKey={bellRingKey} size={20} />
        </button>
      </div>
    </header>
  );
}
