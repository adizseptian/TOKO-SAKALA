import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import { ApiError, checkOwnerSessionStatus, createOwnerSession } from '@/api/authClient';
import { OwnerOnboardingBento } from '@/components/OwnerOnboardingBento';
import { AppSplashScreen } from '@/components/ui/AppSplashScreen';
import { BerandaLoadingSkeleton } from '@/components/ui/BerandaLoadingSkeleton';
import { SakalaBrandLogo } from '@/components/ui/SakalaBrandLogo';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { importWithRetry, isDynamicImportFetchError } from '@/lib/lazyWithRetry';

let inFlightAppPromise: Promise<typeof import('../App')> | null = null;

function AuthenticatedAppLoadFallback({
  theme,
  onRetry,
}: {
  theme: string;
  onRetry: () => void;
}) {
  return (
    <div className="auth-overlay" data-theme={theme}>
      <div className="auth-card" role="alert">
        <SakalaBrandLogo size="lg" className="auth-brand-lockup" subtitle="TOKO MODE" />
        <SakalaCompanionSpot
          variant="recovery"
          mood="sad"
          emote="tear"
          size={90}
          tips={[
            'Tenang, catatan toko aman. Muat ulang sebentar ya.',
            'Kalau sinyal udah aman, ketuk Coba Lagi di bawah.',
          ]}
          mascotAriaLabel="SAKA menemani saat memuat ulang halaman"
        />
        <h1 className="auth-title">Gagal memuat ruang toko</h1>
        <p className="auth-desc">
          Koneksi terputus sementara atau aplikasi baru saja diperbarui. Muat ulang halaman untuk melanjutkan.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: 'auto' }}>
          <button
            type="button"
            className="auth-submit"
            onClick={() => window.location.reload()}
          >
            Muat Ulang Halaman
          </button>
          <button
            type="button"
            className="auth-submit"
            style={{
              background: 'var(--soft-active-bg)',
              color: 'var(--brand-tint-text)',
              boxShadow: 'none',
            }}
            onClick={onRetry}
          >
            Coba Muat Ulang Komponen
          </button>
        </div>
      </div>
    </div>
  );
}

const loadAuthenticatedAppModule = (
  theme: string,
  onRetry: () => void,
): Promise<{ default: ComponentType<AuthenticatedAppEntryProps> }> => {
  if (!inFlightAppPromise) {
    inFlightAppPromise = importWithRetry(() => import('../App'), '/src/App.tsx').catch((error) => {
      inFlightAppPromise = null;
      throw error;
    });
  }
  return inFlightAppPromise.catch((error) => {
    if (isDynamicImportFetchError(error)) {
      const FallbackView: ComponentType<AuthenticatedAppEntryProps> = () => (
        <AuthenticatedAppLoadFallback theme={theme} onRetry={onRetry} />
      );
      return { default: FallbackView };
    }
    throw error;
  });
};

interface AuthenticatedAppEntryProps {
  initialSessionChecked?: boolean;
  initialAuthenticated?: boolean;
  initialPreviewMode?: boolean;
}

interface BoundaryProps {
  theme: string;
  onRetry: () => void;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class AuthenticatedAppErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Error is handled via recovery UI so the app does not crash with an unhandled screen error.
  }

  render() {
    if (this.state.hasError) {
      return (
        <AuthenticatedAppLoadFallback
          theme={this.props.theme}
          onRetry={() => {
            this.setState({ hasError: false });
            this.props.onRetry();
          }}
        />
      );
    }
    return this.props.children;
  }
}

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
    <main
      className="sakala-beranda-sk-fallback-shell"
      data-theme={theme}
      aria-label="Memuat beranda TOKO SAKALA"
    >
      <div className="sakala-beranda-sk-fallback-inner">
        <BerandaLoadingSkeleton includeHeader />
      </div>
    </main>
  );
}

export function OwnerAuthShell() {
  const [theme] = useState<string>(readSavedTheme);
  const [splashLeaving, setSplashLeaving] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [appRetryNonce, setAppRetryNonce] = useState(0);
  const preloadedAppRef = useRef(false);

  const handleSplashLeaving = useCallback(() => {
    setSplashLeaving(true);
  }, []);

  const handleSplashFinished = useCallback(() => {
    setSplashLeaving(true);
    setSplashDone(true);
  }, []);

  const retryLoadAuthenticatedApp = useCallback(() => {
    inFlightAppPromise = null;
    preloadedAppRef.current = false;
    setAppRetryNonce((n) => n + 1);
  }, []);

  const LazyAuthenticatedApp = useMemo(() => {
    void appRetryNonce;
    return lazy(() => loadAuthenticatedAppModule(theme, retryLoadAuthenticatedApp));
  }, [theme, retryLoadAuthenticatedApp, appRetryNonce]);

  const preloadAppBundle = useCallback(() => {
    if (preloadedAppRef.current) return;
    preloadedAppRef.current = true;
    if (!inFlightAppPromise) {
      inFlightAppPromise = importWithRetry(() => import('../App'), '/src/App.tsx').catch((error) => {
        inFlightAppPromise = null;
        preloadedAppRef.current = false;
        throw error;
      });
    }
    void inFlightAppPromise.catch(() => {
      preloadedAppRef.current = false;
    });
  }, []);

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
  }, [preloadAppBundle]);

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
      onLeaving={handleSplashLeaving}
      onFinished={handleSplashFinished}
    />
  ) : null;

  if (sessionChecked && authenticated) {
    return (
      <>
        <AuthenticatedAppErrorBoundary
          theme={theme}
          onRetry={retryLoadAuthenticatedApp}
        >
          <Suspense fallback={<AuthTransitionFallback theme={theme} />}>
            <LazyAuthenticatedApp
              key={appRetryNonce}
              initialSessionChecked
              initialAuthenticated
              initialPreviewMode={previewMode}
            />
          </Suspense>
        </AuthenticatedAppErrorBoundary>
        {splashOverlay}
      </>
    );
  }

  return (
    <>
      <OwnerOnboardingBento
        theme={theme}
        introPending={!splashLeaving && !splashDone}
        sessionChecked={sessionChecked}
        previewMode={previewMode}
        keyInput={keyInput}
        busy={busy}
        errorMessage={errorMessage}
        onKeyInputFocus={preloadAppBundle}
        onKeyInputChange={(nextValue) => {
          preloadAppBundle();
          setKeyInput(nextValue);
        }}
        onSubmit={handleSubmit}
      />
      {splashOverlay}
    </>
  );
}
