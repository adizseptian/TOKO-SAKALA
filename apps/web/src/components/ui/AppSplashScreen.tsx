import { useEffect, useId, useState } from 'react';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';

export interface AppSplashScreenProps {
  theme: string;
  sessionReady: boolean;
  onFinished?: () => void;
}

const MIN_SPLASH_MS = 1650;
const FADE_OUT_MS = 340;
const REDUCED_MOTION_MS = 480;

export function AppSplashScreen({ theme, sessionReady, onFinished }: AppSplashScreenProps) {
  const uid = useId().replace(/:/g, '');
  const patternId = `sakala-doodle-${uid}`;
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
  }, [leaving, onFinished]);

  if (gone) return null;

  return (
    <div
      className={`sakala-splash ${leaving ? 'is-leaving' : ''}`}
      data-theme={theme}
      role="status"
      aria-live="polite"
      aria-label="Memuat TOKO SAKALA — ketuk untuk lewati"
      onClick={dismissNow}
    >
      {/* Bespoke Seamless Store Goods Line-Art Doodle Wallpaper */}
      <svg
        className="sakala-splash-doodle"
        width="100%"
        height="100%"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <pattern
            id={patternId}
            width="280"
            height="280"
            patternUnits="userSpaceOnUse"
          >
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* 1. Botol Minuman (upper-left) */}
              <g transform="translate(32 32) rotate(-12)">
                <rect x="-5" y="-17" width="10" height="4.5" rx="1.5" />
                <path d="M-4 -12.5 L-4 -8 C-7.5 -5.5 -8.5 -2 -8.5 4 L-8.5 15 C-8.5 17 -7 18.5 -5 18.5 L5 18.5 C7 18.5 8.5 17 8.5 15 L8.5 4 C8.5 -2 7.5 -5.5 4 -8 L4 -12.5 Z" />
                <path d="M-8 3 C-3 1 3 5 8 3" opacity="0.7" />
                <path d="M-8 10 L8 10" opacity="0.55" />
              </g>

              {/* 2. Cup Mie Instan & Uap (top-center) */}
              <g transform="translate(118 30) rotate(10)">
                <path d="M-12 -5 L12 -5 L9 14 C8.7 16 7.2 17 5.2 17 L-5.2 17 C-7.2 17 -8.7 16 -9 14 Z" />
                <path d="M-14 -5 L14 -5" />
                <path d="M-11 -9 L11 -9 L12 -5" />
                <path d="M-7 2 Q-3.5 -1 0 2 T7 2" opacity="0.75" />
                <path d="M-4 -13 C-5.5 -16 -2.5 -18 -4 -21" opacity="0.65" />
                <path d="M4 -13 C2.5 -16 5.5 -18 4 -21" opacity="0.65" />
              </g>

              {/* 3. Kotak Susu / Minuman Kemasan + Sedotan (top-right) */}
              <g transform="translate(206 36) rotate(-9)">
                <path d="M-9 -6 L9 -6 L9 16 L-9 16 Z" />
                <path d="M-9 -6 L-4 -13 L6 -13 L9 -6" />
                <path d="M4 -13 L6 -20 L12 -21" />
                <circle cx="0" cy="5" r="3.2" opacity="0.75" />
              </g>

              {/* 4. Keranjang Belanja Toko (right-upper, wraps neatly with edge margin) */}
              <g transform="translate(254 102) rotate(11)">
                <path d="M-14 -3 L14 -3 L11 13 C10.6 15 9.2 16 7.2 16 L-7.2 16 C-9.2 16 -10.6 15 -11 13 Z" />
                <path d="M-15.5 -3 L15.5 -3" />
                <path d="M-7 -3 L-3 -12" />
                <path d="M7 -3 L3 -12" />
                <path d="M-4 3 L-4 10 M0 3 L0 10 M4 3 L4 10" opacity="0.7" />
              </g>

              {/* 5. Bungkus Snack / Keripik (left-middle) */}
              <g transform="translate(48 118) rotate(13)">
                <path d="M-11 -14 L-8 -16 L-5 -14 L-2 -16 L1 -14 L4 -16 L7 -14 L10 -16 L11 -14 L10 14 L8 16 L5 14 L2 16 L-1 14 L-4 16 L-7 14 L-10 16 L-11 14 C-10 4 -10 -4 -11 -14 Z" />
                <circle cx="0" cy="0" r="4.5" opacity="0.75" />
                <path d="M-5 -8 L5 -8 M-5 8 L5 8" opacity="0.6" />
              </g>

              {/* 6. Struk / Nota Belanja (center-upper) */}
              <g transform="translate(142 108) rotate(-8)">
                <path d="M-11 -16 L11 -16 L11 15 L7.5 12 L4 15 L0 12 L-4 15 L-7.5 12 L-11 15 Z" />
                <path d="M-6 -9 L6 -9" />
                <path d="M-6 -3 L3 -3" opacity="0.75" />
                <path d="M-6 3 L6 3" opacity="0.75" />
                <path d="M-1 8 L6 8" />
              </g>

              {/* 7. Karung Beras / Bahan Pokok (center-right) */}
              <g transform="translate(216 146) rotate(7)">
                <path d="M-6 -15 C-3 -17 3 -17 6 -15 L4 -9 L-4 -9 Z" />
                <path d="M-6 -9 L6 -9" />
                <path d="M-5 -9 C-12 -3 -13 10 -8 16 C-4 18 4 18 8 16 C13 10 12 -3 5 -9" />
                <path d="M0 -2 L0 10 M-3 2 L0 5 L3 2" opacity="0.65" />
              </g>

              {/* 8. Cangkir Kopi / Seduhan Hangat (bottom-left) */}
              <g transform="translate(34 204) rotate(-13)">
                <path d="M-10 -4 L8 -4 L7 7 C6.5 12 3 14 -1 14 C-5 14 -8.5 12 -9 7 Z" />
                <path d="M8 -2 C13 -2 13 6 7.5 6" />
                <path d="M-12 17 L10 17" />
                <path d="M-4 -9 C-5.5 -12 -2.5 -14 -4 -17 M2 -9 C0.5 -12 3.5 -14 2 -17" opacity="0.65" />
              </g>

              {/* 9. Pouch Minyak / Isi Ulang (center-lower-left) */}
              <g transform="translate(106 196) rotate(9)">
                <rect x="3" y="-18" width="5" height="4" rx="1" transform="rotate(24 5 -16)" />
                <path d="M-9 -12 L2 -12 L9 -6 L11 14 C11 16 9.5 17 7.5 17 L-7.5 17 C-9.5 17 -11 16 -11 14 Z" />
                <path d="M0 -3 C-3 1 -4 5 0 8 C4 5 3 1 0 -3 Z" opacity="0.75" />
              </g>

              {/* 10. Kaleng Biskuit / Sarden (lower-right) */}
              <g transform="translate(194 220) rotate(-10)">
                <ellipse cx="0" cy="-10" rx="11" ry="3.5" />
                <path d="M-11 -10 L-11 10 C-11 12.2 -6 14 0 14 C6 14 11 12.2 11 10 L11 -10" />
                <path d="M-11 0 C-6 2 6 2 11 0" opacity="0.7" />
              </g>

              {/* 11. Label Harga / Tag Toko (right-lower) */}
              <g transform="translate(254 204) rotate(14)">
                <path d="M-8 -14 L3 -14 L12 -3 L1 14 L-11 4 Z" />
                <circle cx="-3.5" cy="-7" r="2" />
                <path d="M-4 1 L4 7" opacity="0.7" />
              </g>

              {/* 12. Toples Jajanan / Warung (bottom-center) */}
              <g transform="translate(136 254) rotate(-5)">
                <rect x="-8" y="-15" width="16" height="4.5" rx="1.5" />
                <path d="M-9 -10.5 L9 -10.5 C12 -7 12 10 9 14 L-9 14 C-12 10 -12 -7 -9 -10.5 Z" />
                <circle cx="-3.5" cy="1" r="2.2" opacity="0.65" />
                <circle cx="3.5" cy="4" r="2.2" opacity="0.65" />
                <circle cx="-2" cy="8" r="2" opacity="0.55" />
              </g>
            </g>

            {/* Quiet Accent Geometric Flourishes */}
            <g
              fill="none"
              stroke="var(--brand-accent, #d99b26)"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.78"
            >
              {/* Small 4-point star sparkles & coins */}
              <path d="M74 64 L74 72 M70 68 L78 68" />
              <circle cx="164" cy="58" r="3" />
              <path d="M88 150 L88 158 M84 154 L92 154" />
              <circle cx="176" cy="162" r="2.5" />
              <path d="M238 154 L244 160 M244 154 L238 160" opacity="0.7" />
              <circle cx="72" cy="248" r="3" />
              <path d="M234 256 L234 264 M230 260 L238 260" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Soft Radial Spotlight Mask — dims doodles cleanly behind center focal stage */}
      <div className="sakala-splash-spotlight" aria-hidden="true" />

      {/* Center Focal Point */}
      <div className="sakala-splash-center">
        <div className="sakala-splash-emblem-stage">
          <span className="sakala-splash-halo" aria-hidden="true" />
          <SakalaMonogramMark size={98} className="sakala-splash-crest" priority />
        </div>

        <div className="sakala-splash-wordmark">
          <div className="sakala-splash-kicker-row">
            <span className="sakala-splash-rule" aria-hidden="true" />
            <span className="sakala-splash-kicker">TOKO</span>
            <span className="sakala-splash-rule" aria-hidden="true" />
          </div>
          <h1 className="sakala-splash-title">SAKALA</h1>
          <p className="sakala-splash-subtitle">
            Pencatatan Toko Modern <span aria-hidden="true">·</span> Akurat &amp; Terpercaya
          </p>
        </div>

        <div className="sakala-splash-progress-track" aria-hidden="true">
          <span className="sakala-splash-progress-bar" />
        </div>
      </div>
    </div>
  );
}
