import { useEffect, useState } from 'react';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';

export interface AppSplashScreenProps {
  theme: string;
  sessionReady: boolean;
  onLeaving?: () => void;
  onFinished?: () => void;
}

const MIN_SPLASH_MS = 750;
const STANDALONE_MIN_SPLASH_MS = 360;
const FADE_OUT_MS = 220;
const REDUCED_MOTION_MS = 140;

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const matchesStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return matchesStandalone || iosStandalone;
}

export function AppSplashScreen({
  theme,
  sessionReady,
  onLeaving,
  onFinished,
}: AppSplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  const dismissNow = () => {
    setLeaving((prev) => (prev ? prev : true));
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minDuration = prefersReduced
      ? REDUCED_MOTION_MS
      : isStandalonePwa()
        ? STANDALONE_MIN_SPLASH_MS
        : MIN_SPLASH_MS;

    const timer = window.setTimeout(() => setMinElapsed(true), minDuration);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (minElapsed && sessionReady && !leaving) {
      setLeaving(true);
    }
  }, [minElapsed, sessionReady, leaving]);

  useEffect(() => {
    if (!leaving) return;
    onLeaving?.();
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const timer = window.setTimeout(
      () => {
        setGone(true);
        onFinished?.();
      },
      prefersReduced ? 60 : FADE_OUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [leaving, onLeaving, onFinished]);

  if (gone) return null;

  return (
    <div
      className={`sakala-splash ${leaving ? 'is-leaving' : ''}`}
      data-theme={theme}
      role="status"
      aria-live="polite"
      aria-label="Memuat TOKO SAKALA, ketuk untuk lewati"
      onClick={dismissNow}
    >
      <div className="sakala-splash-center">
        <div className="sakala-splash-emblem-stage">
          <span className="sakala-splash-aura" aria-hidden="true" />
          <span className="sakala-splash-aura-accent" aria-hidden="true" />
          <span className="sakala-splash-ring" aria-hidden="true" />
          <SakalaMonogramMark size={88} className="sakala-splash-crest" priority />
        </div>
        <div className="sakala-splash-wordmark">
          <span className="sakala-splash-kicker">TOKO</span>
          <span className="sakala-splash-title">SAKALA</span>
          <span className="sakala-splash-sub">TOKO MODE</span>
        </div>
        <div className="sakala-splash-track" aria-hidden="true">
          <span className="sakala-splash-track-bar" />
        </div>
      </div>
    </div>
  );
}
