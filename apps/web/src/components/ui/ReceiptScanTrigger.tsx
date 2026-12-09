import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, FileSpreadsheet, Image as ImageIcon, Loader2, ReceiptText, X } from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { isSupportedReceiptDocumentFile } from '@/utils/documentToMarkdown';
import type { ReceiptCatalogProduct } from '@/utils/receiptParser';
import {
  processReceiptDocumentSource,
  processReceiptImageSource,
  processReceiptTextSource,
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
  const documentInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [showTextBox, setShowTextBox] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [busyStage, setBusyStage] = useState<string | null>(null);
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
          setCameraError('Izin kamera belum aktif atau kamera tidak terdeteksi. Anda bisa memilih file nota secara manual.');
        }
      });

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [showLiveCamera, stopCameraStream]);

  const handleFileSelected = async (file: File | Blob | null) => {
    if (!file) return;
    if ('name' in file && isSupportedReceiptDocumentFile(file)) {
      await handleDocumentSelected(file);
      return;
    }
    setBusyStage('Menyiapkan foto nota...');
    try {
      const result = await processReceiptImageSource(file, catalog, setBusyStage);
      setShowTextBox(false);
      setPastedText('');
      onScanResult(result);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Gagal membaca foto nota. Coba ulangi atau input manual.');
    } finally {
      setBusyStage(null);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleDocumentSelected = async (file: File | Blob | null) => {
    if (!file) return;
    setBusyStage('Membaca dokumen faktur...');
    try {
      const result = await processReceiptDocumentSource(file, catalog, setBusyStage);
      setShowTextBox(false);
      setPastedText('');
      onScanResult(result);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Gagal membaca file dokumen faktur.');
    } finally {
      setBusyStage(null);
      if (documentInputRef.current) documentInputRef.current.value = '';
    }
  };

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
      onError('Kamera belum siap. Tunggu sejenak atau pilih foto dari file.');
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

  const handleParseText = async () => {
    if (!pastedText.trim()) {
      onError('Tempel teks nota atau pesan supplier terlebih dahulu.');
      return;
    }
    setBusyStage('Membaca teks nota...');
    try {
      const result = await processReceiptTextSource(pastedText, catalog, setBusyStage);
      setShowTextBox(false);
      setPastedText('');
      onScanResult(result);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Gagal memetakan teks nota.');
    } finally {
      setBusyStage(null);
    }
  };

  const isBusy = Boolean(busyStage);

  return (
    <div className={`receipt-trigger-card ${compact ? 'is-compact' : ''}`}>
      {/* Dedicated native rear-camera capture input */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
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
        className="sr-only"
        aria-label="Pilih atau foto nota belanja"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleFileSelected(picked);
        }}
      />

      {/* 0-Token Document picker input (Excel, CSV, digital PDF, Word) */}
      <input
        ref={documentInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.tsv,.pdf,.docx,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        aria-label="Pilih file faktur Excel, PDF, atau Word"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleDocumentSelected(picked);
        }}
      />

      <div className="receipt-trigger-head">
        <div className="receipt-trigger-title-wrap">
          <span className="receipt-trigger-icon" aria-hidden="true">
            <ReceiptText size={16} />
          </span>
          <div>
            <strong className="receipt-trigger-title">Isi dari Nota / Struk</strong>
            <p className="receipt-trigger-sub">
              Foto nota atau dokumen hanya diproses sementara di memori lalu langsung dibuang.
            </p>
          </div>
        </div>
      </div>

      {busyStage ? (
        <div className="receipt-busy-banner" role="status" aria-live="polite">
          <Loader2 size={16} className="receipt-spin-icon" aria-hidden="true" />
          <span>{busyStage}</span>
        </div>
      ) : (
        <div className="receipt-trigger-actions-stack">
          <div className="receipt-trigger-actions">
            <button
              type="button"
              className="btn btn-primary receipt-trigger-btn"
              disabled={disabled || isBusy}
              onClick={handleDirectCameraClick}
            >
              <Camera size={16} aria-hidden="true" />
              <span>Foto Kamera</span>
            </button>
            <button
              type="button"
              className="btn btn-paper receipt-trigger-btn"
              disabled={disabled || isBusy}
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImageIcon size={16} aria-hidden="true" />
              <span>Pilih Galeri</span>
            </button>
          </div>
          <div className="receipt-trigger-actions">
            <button
              type="button"
              className={`btn btn-paper receipt-trigger-btn is-paste ${showTextBox ? 'is-active' : ''}`}
              disabled={disabled || isBusy}
              aria-expanded={showTextBox}
              onClick={() => setShowTextBox((prev) => !prev)}
            >
              <ClipboardPaste size={16} aria-hidden="true" />
              <span>Tempel Teks / WA</span>
            </button>
            <button
              type="button"
              className="btn btn-paper receipt-trigger-btn"
              disabled={disabled || isBusy}
              onClick={() => documentInputRef.current?.click()}
            >
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span>File Excel / PDF / Word</span>
            </button>
          </div>
        </div>
      )}

      {showTextBox && !isBusy && (
        <div className="receipt-paste-box">
          <div className="receipt-paste-head">
            <label htmlFor="receipt-paste-textarea" className="receipt-paste-label">
              Tempel teks nota / rincian WhatsApp supplier
            </label>
            <button
              type="button"
              className="receipt-paste-close"
              aria-label="Tutup kolom tempel teks nota"
              onClick={() => setShowTextBox(false)}
            >
              <X size={15} />
            </button>
          </div>
          <textarea
            id="receipt-paste-textarea"
            rows={4}
            className="field-input receipt-paste-textarea"
            placeholder={'Contoh:\nToko Grosir Maju\nMIE GRG 2 DS @112.000 = 224.000\nKopi Kapal Api 3 rcg @12rb'}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary receipt-paste-submit"
            disabled={disabled || !pastedText.trim()}
            onClick={() => void handleParseText()}
          >
            Proses Teks Nota
          </button>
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
                <div className="receipt-camera-guide" aria-hidden="true" />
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
