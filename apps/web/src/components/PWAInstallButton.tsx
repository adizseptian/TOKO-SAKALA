import { SolarDownloadMinimalisticLinear, SolarShareLinear, SolarSmartphoneLinear } from './icons/SolarFocusIcons';
import { useEffect, useState } from 'react';
import { ResponsiveSheet } from './ResponsiveSheet';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Standalone PWA install button & iOS Safari install instructions sheet.
 */
export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    setIsIosSafari(ios);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) {
    return (
      <div className="pwa-installed-badge">
        <SolarSmartphoneLinear size={16} />
        <span>Terpasang sebagai Aplikasi Layar Utama</span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-paper"
        onClick={handleInstallClick}
        style={{
          minHeight: '44px',
          fontSize: '12.5px',
          padding: '8px 14px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          fontWeight: 700,
        }}
      >
        {isIosSafari && !deferredPrompt ? <SolarShareLinear size={16} /> : <SolarDownloadMinimalisticLinear size={16} />}
        <span>Pasang di Layar Utama (Aplikasi)</span>
      </button>

      <ResponsiveSheet
        open={showIosGuide}
        onOpenChange={setShowIosGuide}
        title="Pasang TOKO SAKALA di HP"
        description="Buka penuh tanpa bar browser seperti aplikasi native."
      >
        <ol className="pwa-guide-steps">
          <li>
            <strong>Android (Chrome):</strong> Ketuk ikon menu <strong>⋮</strong> di kanan atas browser, lalu pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.
          </li>
          <li>
            <strong>iPhone / iPad (Safari):</strong> Ketuk tombol <strong>Bagikan (ikon panah ke atas)</strong> di bawah layar, geser ke bawah, lalu ketuk <strong>Tambah ke Layar Utama</strong>.
          </li>
        </ol>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowIosGuide(false)}
          style={{ width: '100%', minHeight: '44px', marginTop: '12px' }}
        >
          Mengerti
        </button>
      </ResponsiveSheet>
    </>
  );
}
