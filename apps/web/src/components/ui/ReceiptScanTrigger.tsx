import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  Loader2,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import type { ReceiptCatalogProduct } from '@/utils/receiptParser';
import {
  processReceiptImageSource,
  type ReceiptProcessResult,
} from '@/utils/receiptPipeline';

export interface ReceiptScanTriggerProps {
  catalog: readonly ReceiptCatalogProduct[];
  disabled?: boolean;
  compact?: boolean;
  onScanResult: (result: ReceiptProcessResult) => void;
  onError: (message: string) => void;
}

export function ReceiptScanTrigger({
  catalog,
  disabled = false,
  compact = false,
  onScanResult,
  onError,
}: ReceiptScanTriggerProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [showLiveCamera, setShowLiveCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  useEffect(() => {
    if (!showLiveCamera) {
      stopCameraStream();
      setCameraError(null);
      return;
    }
    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera langsung tidak didukung browser ini. Gunakan tombol pilih file kamera.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Izin kamera belum aktif atau kamera tidak terdeteksi. Anda bisa memilih foto nota dari galeri.');
        }
      });

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [showLiveCamera, stopCameraStream]);

  const handleFileSelected = async (file: File | Blob | null) => {
    if (!file) return;
    setScanError(null);
    setBusyStage('Membaca struk...');
    try {
      const result = await processReceiptImageSource(file, catalog, setBusyStage);
      onScanResult(result);
    } catch (error) {
      const errMsg =
        error instanceof Error && error.message
          ? error.message
          : 'Gagal terbaca — coba foto lebih terang atau isi manual.';
      setScanError(errMsg);
      onError(errMsg);
    } finally {
      setBusyStage(null);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const isBusy = Boolean(busyStage);

  const handleDirectCameraClick = () => {
    if (disabled || isBusy) return;
    const isCoarseMobile =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (isCoarseMobile) {
      // Opens native rear camera directly in 1 tap on Android/iOS without forcing gallery
      cameraInputRef.current?.click();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      setShowLiveCamera(true);
      return;
    }

    cameraInputRef.current?.click();
  };

  const handleSnapLiveCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      onError('Kamera belum siap. Tunggu sejenak atau pilih foto dari galeri.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onError('Gagal menangkap gambar dari kamera.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        stopCameraStream();
        setShowLiveCamera(false);
        if (blob) {
          void handleFileSelected(blob);
        } else {
          onError('Gagal mengambil foto kamera. Coba lagi.');
        }
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div className={`receipt-trigger-card ${compact ? 'is-compact' : 'is-studio'}`}>
      {/* Dedicated native rear-camera capture input */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        tabIndex={-1}
        data-vaul-no-drag="true"
        className="sr-only"
        aria-label="Ambil foto nota langsung dari kamera"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleFileSelected(picked);
        }}
      />

      {/* Dedicated gallery / screenshot file picker input */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        data-vaul-no-drag="true"
        className="sr-only"
        aria-label="Pilih atau foto nota belanja"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleFileSelected(picked);
        }}
      />

      {compact ? (
        <div className="receipt-compact-stack">
          <div className="receipt-compact-head">
            <div className="receipt-compact-brand">
              <span
                className="receipt-trigger-icon is-compact"
                data-motion={busyStage ? 'scan' : undefined}
                aria-hidden="true"
              >
                <ReceiptText size={14} strokeWidth={2.2} />
              </span>
              <strong className="receipt-trigger-title">Isi dari Nota / Struk</strong>
            </div>

            <span className="receipt-compact-meta">
              <ShieldCheck size={12} aria-hidden="true" />
              <span>
                <span className="receipt-ram-prefix">RAM · </span>Auto-Hapus
              </span>
            </span>
          </div>

          {busyStage ? (
            <div className="receipt-busy-banner is-compact" role="status" aria-live="polite" data-motion="scan">
              <Loader2 size={15} className="receipt-spin-icon" aria-hidden="true" />
              <span>{busyStage}</span>
            </div>
          ) : (
            <div className="receipt-compact-actions" role="group" aria-label="Pilih sumber foto nota">
              <button
                type="button"
                className="receipt-pill-btn is-camera group"
                aria-label="Foto Kamera"
                disabled={disabled || isBusy}
                onClick={handleDirectCameraClick}
              >
                <span data-hover-motion="hop" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <Camera size={15} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span>Foto Kamera</span>
              </button>
              <button
                type="button"
                className="receipt-pill-btn group"
                aria-label="Pilih Galeri"
                disabled={disabled || isBusy}
                onClick={() => galleryInputRef.current?.click()}
              >
                <span data-hover-motion="hop" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <ImageIcon size={15} strokeWidth={2.1} aria-hidden="true" />
                </span>
                <span>Pilih Galeri</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="receipt-studio-hero">
          <div className="receipt-studio-top">
            <span className="receipt-studio-eyebrow">
              <ReceiptText size={14} aria-hidden="true" />
              <span>Isi dari Nota / Struk</span>
            </span>
            <span className="receipt-studio-ram-pill">
              <ShieldCheck size={12} aria-hidden="true" />
              <span>RAM · Auto-Hapus</span>
            </span>
          </div>

          <div className="receipt-studio-body">
            <h3 className="receipt-studio-headline">Foto Nota atau Struk Belanja</h3>
            <p className="receipt-studio-desc">
              Ambil foto struk thermal atau bon kontan — dibaca otomatis lalu langsung dihapus dari memori.
            </p>
            <div className="receipt-step-strip is-hero" aria-label="Alur pembacaan nota">
              <span className="receipt-step-pill is-active">1. Foto</span>
              <span className="receipt-step-sep" aria-hidden="true">→</span>
              <span className="receipt-step-pill">2. Baca</span>
              <span className="receipt-step-sep" aria-hidden="true">→</span>
              <span className="receipt-step-pill">3. Cek</span>
              <span className="receipt-step-sep" aria-hidden="true">→</span>
              <span className="receipt-step-pill">4. Simpan</span>
            </div>
          </div>

          {scanError && !busyStage && (
            <div className="receipt-scan-error-box" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Gagal terbaca — coba foto lebih terang atau isi manual.</span>
            </div>
          )}

          {busyStage ? (
            <div className="receipt-studio-busy" role="status" aria-live="polite" data-motion="scan">
              <Loader2 size={16} className="receipt-spin-icon" aria-hidden="true" />
              <span>{busyStage}</span>
            </div>
          ) : (
            <div className="receipt-studio-actions">
              <button
                type="button"
                className="receipt-studio-primary-btn group"
                disabled={disabled || isBusy}
                onClick={handleDirectCameraClick}
              >
                <span data-hover-motion="hop" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <Camera size={17} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span>Foto Kamera</span>
              </button>
              <button
                type="button"
                className="receipt-studio-secondary-btn group"
                disabled={disabled || isBusy}
                onClick={() => galleryInputRef.current?.click()}
              >
                <span data-hover-motion="hop" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <ImageIcon size={17} strokeWidth={2.1} aria-hidden="true" />
                </span>
                <span>Pilih Galeri</span>
              </button>
            </div>
          )}
        </div>
      )}

      <ResponsiveSheet
        open={showLiveCamera}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            stopCameraStream();
          }
          setShowLiveCamera(nextOpen);
        }}
        title="Foto Nota Langsung"
        description="Posisikan nota di dalam bingkai lalu tekan Jepret Nota. Foto tidak disimpan."
        snapPoints={[0.78, 0.94]}
        zIndex={12095}
      >
        <div className="receipt-camera-sheet-body">
          {cameraError ? (
            <div className="receipt-camera-fallback-box">
              <p>{cameraError}</p>
              <button
                type="button"
                className="btn btn-primary receipt-trigger-btn"
                onClick={() => {
                  setShowLiveCamera(false);
                  cameraInputRef.current?.click();
                }}
              >
                <Camera size={16} aria-hidden="true" />
                <span>Buka Kamera / File Perangkat</span>
              </button>
            </div>
          ) : (
            <>
              <div className="receipt-camera-viewfinder">
                <video
                  ref={videoRef}
                  playsInline
                  autoPlay
                  muted
                  className="receipt-camera-video"
                />
                <div className="receipt-camera-guide" aria-hidden="true">
                  <span className="receipt-camera-corner is-tl" />
                  <span className="receipt-camera-corner is-tr" />
                  <span className="receipt-camera-corner is-bl" />
                  <span className="receipt-camera-corner is-br" />
                </div>
              </div>
              <div className="receipt-camera-controls">
                <button
                  type="button"
                  className="btn btn-paper receipt-trigger-btn"
                  onClick={() => {
                    setShowLiveCamera(false);
                    galleryInputRef.current?.click();
                  }}
                >
                  <ImageIcon size={16} aria-hidden="true" />
                  <span>Pilih Galeri</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary receipt-trigger-btn"
                  disabled={!cameraReady}
                  onClick={handleSnapLiveCamera}
                >
                  <Camera size={16} aria-hidden="true" />
                  <span>{cameraReady ? 'Jepret Nota' : 'Menyalakan Kamera...'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
