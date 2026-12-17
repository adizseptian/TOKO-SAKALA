import { useEffect, useState } from 'react';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';

export interface AppSplashScreenProps {
  theme: string;
  sessionReady: boolean;
  onLeaving?: () => void;
  onFinished?: () => void;
}

const MIN_SPLASH_MS = 920;
const FADE_OUT_MS = 360;
const REDUCED_MOTION_MS = 220;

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
    if (typeof document !== 'undefined') {
      const bootEl = document.getElementById('sakala-boot-splash');
      if (bootEl) {
        bootEl.remove();
      }
    }
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const timer = window.setTimeout(
      () => setMinElapsed(true),
      prefersReduced ? REDUCED_MOTION_MS : MIN_SPLASH_MS,
    );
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
          <SakalaMonogramMark size={96} className="sakala-splash-crest" priority />
        </div>
        <div className="sakala-splash-track" aria-hidden="true">
          <span className="sakala-splash-track-bar" />
        </div>
        <span className="sakala-sr-only">TOKO SAKALA</span>
      </div>
    </div>
  );
}
