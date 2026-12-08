import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, checkOwnerSessionStatus, createOwnerSession } from '@/api/authClient';

const LazyAuthenticatedApp = lazy(() => import('../App'));

function readSavedTheme(): string {
  if (typeof window === 'undefined') return 'emerald';
  try {
    const saved = window.localStorage.getItem('toko-sakala-theme');
    if (saved === 'emerald' || saved === 'gold' || saved === 'amethyst' || saved === 'obsidian' || saved === 'dark') {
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
        <div className="auth-icon-box" aria-hidden="true">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
            <path d="m21 2-9.6 9.6" />
            <circle cx="7.5" cy="15.5" r="5.5" />
          </svg>
        </div>
        <h1 className="auth-title">TOKO SAKALA</h1>
        <p className="auth-desc">Menyiapkan catatan dan ringkasan toko Anda...</p>
      </div>
    </div>
  );
}

export function OwnerAuthShell() {
  const [theme] = useState<string>(readSavedTheme);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const preloadedAppRef = useRef(false);

  const preloadAppBundle = () => {
    if (preloadedAppRef.current) return;
    preloadedAppRef.current = true;
    void import('../App');
  };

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

  if (sessionChecked && authenticated) {
    return (
      <Suspense fallback={<AuthTransitionFallback theme={theme} />}>
        <LazyAuthenticatedApp
          initialSessionChecked
          initialAuthenticated
          initialPreviewMode={previewMode}
        />
      </Suspense>
    );
  }

  return (
    <div className="auth-overlay" data-theme={theme} role="dialog" aria-modal="true" aria-labelledby="owner-auth-title">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-icon-box" aria-hidden="true">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
            <path d="m21 2-9.6 9.6" />
            <circle cx="7.5" cy="15.5" r="5.5" />
          </svg>
        </div>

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
  );
}
