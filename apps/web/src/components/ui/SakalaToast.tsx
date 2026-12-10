import type { CSSProperties } from 'react';
import { Toaster, toast, type ExternalToast } from 'sonner';

export type SakalaToastTone = 'success' | 'error' | 'warning' | 'info' | 'neutral';

export interface SakalaToasterProps {
  theme?: string;
}

const RECENT_TOAST_WINDOW_MS = 1200;
const recentToastHistory = new Map<string, { id: string | number; ts: number }>();

const TOAST_DURATIONS: Record<SakalaToastTone, number> = {
  success: 2800,
  info: 3200,
  neutral: 3200,
  warning: 4600,
  error: 5400,
};

function ToastSuccessGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className="sakala-toast-glyph sakala-toast-glyph-success"
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="8.25"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      <path
        d="M6.2 10.35L8.75 12.9L14.1 7.3"
        stroke="currentColor"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="sakala-toast-draw sakala-check-path"
      />
    </svg>
  );
}

function ToastErrorGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className="sakala-toast-glyph sakala-toast-glyph-error"
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="8"
        stroke="currentColor"
        strokeWidth="1.75"
        className="sakala-toast-draw sakala-ring-path"
      />
      <path
        d="M10 6.2V10.6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="sakala-toast-draw sakala-stem-path"
      />
      <circle cx="10" cy="13.55" r="1.1" fill="currentColor" />
    </svg>
  );
}

function ToastWarningGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className="sakala-toast-glyph sakala-toast-glyph-warning"
      aria-hidden="true"
    >
      <path
        d="M8.88 3.62L2.48 14.82C1.96 15.73 2.62 16.85 3.66 16.85H16.34C17.38 16.85 18.04 15.73 17.52 14.82L11.12 3.62C10.61 2.72 9.39 2.72 8.88 3.62Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        className="sakala-toast-draw sakala-triangle-path"
      />
      <path
        d="M10 7.65V11.25"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
      />
      <circle cx="10" cy="13.95" r="1.05" fill="currentColor" />
    </svg>
  );
}

function ToastInfoGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className="sakala-toast-glyph sakala-toast-glyph-info"
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="8"
        stroke="currentColor"
        strokeWidth="1.7"
        className="sakala-toast-draw sakala-ring-path"
      />
      <path
        d="M10 9.15V13.65"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="sakala-toast-draw sakala-stem-path"
      />
      <circle cx="10" cy="6.45" r="1.1" fill="currentColor" />
    </svg>
  );
}

function ToastLoadingGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className="sakala-toast-spinner"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
      <path
        d="M10 2.5A7.5 7.5 0 0 1 17.5 10"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ToastCloseGlyph() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      className="sakala-toast-close-svg"
      aria-hidden="true"
    >
      <path
        d="M4.25 4.25L11.75 11.75M11.75 4.25L4.25 11.75"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Classifies Indonesian operational toast messages into accurate semantic tones
 * so validation nudges, closed-period blocks, sync failures, and confirmations
 * never fall back to vague neutral styling.
 */
export function classifyToastMessage(msg: string): SakalaToastTone {
  const normalized = msg.trim();
  if (!normalized) return 'neutral';

  if (
    /gagal|konflik|tidak boleh|melebihi|belum konsisten|tidak ada koneksi|habis masa|berakhir|tidak ditemukan|terputus|salah|ditolak/i.test(
      normalized,
    )
  ) {
    return 'error';
  }

  if (
    /^mode pilih|kembali ke waktu|sudah di waktu|diringkas|dibuang dari memori|siap dibagikan|sesi pemilik ditutup|dikembalikan ke status/i.test(
      normalized,
    )
  ) {
    return 'info';
  }

  if (
    /harus\b|belum ada|belum dapat dipastikan|belum tercatat|belum terdeteksi|periode.*ditutup|sudah ditutup|sudah ada|nonaktifkan|tambahkan.*dulu|tambahkan minimal|\bisi\b|\bpilih\b|periksa|lengkapi|masih 0|coba lagi/i.test(
      normalized,
    )
  ) {
    return 'warning';
  }

  if (
    /tersimpan|berhasil|dimuat|dipulihkan|tersinkron|cocok|disalin|terhubung|ditandai|ditambahkan|dihapus|dinonaktifkan|diperbarui|diurungkan|diisi pas|diatur:|diubah menjadi|direset|terbaca|dipetakan/i.test(
      normalized,
    )
  ) {
    return 'success';
  }

  return 'neutral';
}

function resolveDedupeId(tone: SakalaToastTone, message: string, now = Date.now()): string | number | undefined {
  const key = `${tone}:${message.trim().toLowerCase()}`;
  const prev = recentToastHistory.get(key);
  if (prev && now - prev.ts < RECENT_TOAST_WINDOW_MS) {
    prev.ts = now;
    return prev.id;
  }
  const freshId = `sk-${tone}-${now}-${Math.random().toString(36).slice(2, 7)}`;
  recentToastHistory.set(key, { id: freshId, ts: now });
  if (recentToastHistory.size > 40) {
    for (const [entryKey, entryVal] of recentToastHistory) {
      if (now - entryVal.ts >= RECENT_TOAST_WINDOW_MS) {
        recentToastHistory.delete(entryKey);
      }
    }
  }
  return freshId;
}

export function resetSakalaToastDedupeForTests(): void {
  recentToastHistory.clear();
}

export function showSakalaToast(
  message: string,
  options?: ExternalToast & { tone?: SakalaToastTone },
): string | number {
  const tone = options?.tone ?? classifyToastMessage(message);
  const duration = options?.duration ?? (options?.action && tone === 'success' ? 5500 : TOAST_DURATIONS[tone]);
  const dedupeId = options?.id ?? resolveDedupeId(tone, message);
  const isSticky = !Number.isFinite(duration);
  const mergedStyle = {
    ...(options?.style ?? {}),
    ...(isSticky ? {} : { '--sakala-toast-ttl': `${Math.max(1200, duration)}ms` }),
  } as CSSProperties;
  const mergedClassName = [options?.className, isSticky ? 'sakala-toast-sticky' : '']
    .filter(Boolean)
    .join(' ') || undefined;

  const payload: ExternalToast = {
    ...options,
    id: dedupeId,
    duration,
    style: mergedStyle,
    ...(mergedClassName ? { className: mergedClassName } : {}),
  };

  switch (tone) {
    case 'error':
      return toast.error(message, payload);
    case 'warning':
      return toast.warning(message, payload);
    case 'success':
      return toast.success(message, payload);
    case 'info':
      return toast.info(message, payload);
    default:
      return toast(message, payload);
  }
}

export function SakalaToaster({ theme = 'emerald' }: SakalaToasterProps) {
  const resolvedTheme = theme === 'obsidian' || theme === 'dark' ? 'dark' : 'light';

  return (
    <Toaster
      position="top-center"
      theme={resolvedTheme}
      richColors={false}
      closeButton
      visibleToasts={3}
      gap={10}
      offset={{ top: 'max(14px, env(safe-area-inset-top, 14px))' }}
      mobileOffset={{
        top: 'max(10px, env(safe-area-inset-top, 10px))',
        left: '12px',
        right: '12px',
      }}
      swipeDirections={['top', 'left', 'right']}
      containerAriaLabel="Notifikasi aplikasi"
      icons={{
        success: <ToastSuccessGlyph />,
        error: <ToastErrorGlyph />,
        warning: <ToastWarningGlyph />,
        info: <ToastInfoGlyph />,
        loading: <ToastLoadingGlyph />,
        close: <ToastCloseGlyph />,
      }}
      toastOptions={{
        duration: 3200,
        closeButtonAriaLabel: 'Tutup notifikasi',
        classNames: {
          toast: 'sakala-toast',
          title: 'sakala-toast-title',
          description: 'sakala-toast-desc',
          icon: 'sakala-toast-icon',
          content: 'sakala-toast-content',
          actionButton: 'sakala-toast-action',
          cancelButton: 'sakala-toast-cancel',
          closeButton: 'sakala-toast-close',
        },
      }}
    />
  );
}
