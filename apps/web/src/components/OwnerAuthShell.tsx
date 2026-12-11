import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, checkOwnerSessionStatus, createOwnerSession } from '@/api/authClient';
import { AppSplashScreen } from '@/components/ui/AppSplashScreen';
import { SakalaBrandLogo } from '@/components/ui/SakalaBrandLogo';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { applyThemeFavicon } from '@/utils/themeFavicon';

const LazyAuthenticatedApp = lazy(() => import('../App'));

function readSavedTheme(): string {
  if (typeof window === 'undefined') return 'emerald';
  try {
    const saved =
      window.localStorage.getItem('toko_sakala_theme') ??
      window.localStorage.getItem('toko-sakala-theme');
    if (saved === 'dark') return 'obsidian';
    if (saved === 'emerald' || saved === 'gold' || saved === 'amethyst' || saved === 'obsidian') {
      return saved;
    }
  } catch {
    // Ignore storage read failure
  }
  return 'emerald';
}

function AuthTransitionFallback({ theme }: { theme: string }) {
  return (
    <div className="auth-overlay" data-theme={theme}>
      <div className="auth-card" aria-busy="true" aria-label="Membuka ruang kerja toko">
        <SakalaBrandLogo size="lg" className="auth-brand-lockup" subtitle="TOKO MODE" />
        <h1 className="auth-title">TOKO SAKALA</h1>
        <p className="auth-desc">Menyiapkan catatan dan ringkasan toko Anda...</p>
      </div>
    </div>
  );
}

export function OwnerAuthShell() {
  const [theme] = useState<string>(readSavedTheme);
  useEffect(() => {
    const resolvedTheme: BentoThemeId =
      theme === 'gold' || theme === 'amethyst' || theme === 'obsidian' ? theme : 'emerald';
    applyThemeFavicon(resolvedTheme);
  }, [theme]);
  const [splashDone, setSplashDone] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const preloadedAppRef = useRef(false);

  const handleSplashFinished = useCallback(() => {
    setSplashDone(true);
  }, []);

  const preloadAppBundle = () => {
    if (preloadedAppRef.current) return;
    preloadedAppRef.current = true;
    void import('../App');
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await checkOwnerSessionStatus();
        if (cancelled) return;
        setPreviewMode(status.previewMode);
        if (status.ok) {
          preloadAppBundle();
          setAuthenticated(true);
        }
      } catch {
        if (!cancelled) {
          setAuthenticated(false);
        }
      } finally {
        if (!cancelled) {
          setSessionChecked(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sessionChecked || !keyInput.trim() || busy) return;
    setBusy(true);
    setErrorMessage(null);
    preloadAppBundle();
    try {
      await createOwnerSession(keyInput.trim());
      setAuthenticated(true);
      setKeyInput('');
    } catch (error) {
      const message = error instanceof ApiError && error.code === 'INVALID_OWNER_CREDENTIALS'
        ? 'Kunci pemilik tidak valid.'
        : error instanceof ApiError && error.status === 429
        ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
        : error instanceof ApiError && error.code === 'OWNER_SESSION_REQUIRED'
        ? 'Sesi pemilik tidak tersimpan di browser. Izinkan cookie untuk situs ini atau buka di tab baru, lalu coba lagi.'
        : error instanceof ApiError && error.code === 'ORIGIN_NOT_ALLOWED'
        ? 'Origin permintaan ditolak server. Muat ulang halaman lalu coba lagi.'
        : error instanceof ApiError && ['DATABASE_UNAVAILABLE', 'DATABASE_NOT_CONFIGURED', 'STORE_NOT_INITIALIZED'].includes(error.code)
        ? 'Database toko belum siap atau tidak terjangkau. Coba lagi.'
        : 'Akses toko belum dapat diverifikasi. Periksa koneksi lalu coba lagi.';
      setErrorMessage(message);
      setAuthenticated(false);
    } finally {
      setSessionChecked(true);
      setBusy(false);
    }
  };

  const splashOverlay = !splashDone ? (
    <AppSplashScreen
      theme={theme}
      sessionReady={sessionChecked}
      onFinished={handleSplashFinished}
    />
  ) : null;

  if (sessionChecked && authenticated) {
    return (
      <>
        <Suspense fallback={<AuthTransitionFallback theme={theme} />}>
          <LazyAuthenticatedApp
            initialSessionChecked
            initialAuthenticated
            initialPreviewMode={previewMode}
          />
        </Suspense>
        {splashOverlay}
      </>
    );
  }

  return (
    <>
      <div className="auth-overlay" data-theme={theme} role="dialog" aria-modal="true" aria-labelledby="owner-auth-title">
        <form className="auth-card" onSubmit={handleSubmit}>
          <SakalaBrandLogo size="lg" className="auth-brand-lockup" subtitle="Pencatatan Toko Modern" />

          <h1 id="owner-auth-title" className="auth-title">
            Akses Pemilik TOKO SAKALA
          </h1>

          <p className="auth-desc">
            Masukkan kunci pemilik untuk membuka data toko. Kunci tidak disimpan di perangkat.
          </p>

          <p className="auth-status-slot">
            {!sessionChecked
              ? 'Memeriksa sesi keamanan...'
              : previewMode
              ? 'Mode pratinjau aktif: masukkan kunci apa saja untuk masuk.'
              : '\u00A0'}
          </p>

          <label htmlFor="owner-api-key" className="auth-label">
            Kunci akses pemilik
          </label>
          <input
            id="owner-api-key"
            type="password"
            autoComplete="current-password"
            className="auth-input"
            value={keyInput}
            onFocus={preloadAppBundle}
            onChange={(e) => {
              preloadAppBundle();
              setKeyInput(e.target.value);
            }}
            required
            placeholder="Masukkan kunci akses"
          />

          <p role={errorMessage ? 'alert' : undefined} className="auth-error">
            {errorMessage ?? '\u00A0'}
          </p>

          <button
            type="submit"
            className="auth-submit"
            disabled={!sessionChecked || busy || !keyInput.trim()}
          >
            {busy ? 'Memverifikasi...' : 'Masuk ke TOKO SAKALA'}
          </button>
        </form>
      </div>
      {splashOverlay}
    </>
  );
}
