import { AlertTriangle, Check, CircleAlert, Info, Loader2, X } from 'lucide-react';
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
    /^mode pilih|kembali ke waktu|sudah di waktu|diringkas|dibuang dari memori|siap dibagikan/i.test(
      normalized,
    )
  ) {
    return 'info';
  }

  if (
    /harus\b|belum ada|belum dapat dipastikan|belum tercatat|periode.*ditutup|sudah ditutup|nonaktifkan|\bisi\b|\bpilih\b|periksa|lengkapi|masih 0|coba lagi/i.test(
      normalized,
    )
  ) {
    return 'warning';
  }

  if (
    /tersimpan|berhasil|dimuat|dipulihkan|tersinkron|cocok|disalin|terhubung|ditandai|dihapus|dinonaktifkan|diatur:|diubah menjadi|direset/i.test(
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
  const payload: ExternalToast = {
    ...options,
    id: dedupeId,
    duration,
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
      gap={8}
      offset={{ top: 'max(14px, env(safe-area-inset-top, 14px))' }}
      mobileOffset={{
        top: 'max(10px, env(safe-area-inset-top, 10px))',
        left: '12px',
        right: '12px',
      }}
      swipeDirections={['top', 'left', 'right']}
      containerAriaLabel="Notifikasi aplikasi"
      icons={{
        success: <Check size={16} strokeWidth={2.5} aria-hidden="true" />,
        error: <CircleAlert size={16} strokeWidth={2.2} aria-hidden="true" />,
        warning: <AlertTriangle size={16} strokeWidth={2.2} aria-hidden="true" />,
        info: <Info size={16} strokeWidth={2.2} aria-hidden="true" />,
        loading: <Loader2 size={16} strokeWidth={2.2} className="sakala-toast-spinner" aria-hidden="true" />,
        close: <X size={14} strokeWidth={2.4} aria-hidden="true" />,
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
