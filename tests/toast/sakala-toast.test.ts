import { beforeEach, describe, expect, it, vi } from 'vitest';

const sonnerMocks = vi.hoisted(() => {
  const fn = vi.fn(() => 'toast-default');
  return {
    toast: Object.assign(fn, {
      success: vi.fn(() => 'toast-success'),
      error: vi.fn(() => 'toast-error'),
      warning: vi.fn(() => 'toast-warning'),
      info: vi.fn(() => 'toast-info'),
    }),
  };
});

vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: sonnerMocks.toast,
}));

import {
  classifyToastMessage,
  resetSakalaToastDedupeForTests,
  showSakalaToast,
} from '../../apps/web/src/components/ui/SakalaToast';

describe('SakalaToast classification, durations, and dedupe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSakalaToastDedupeForTests();
  });

  it('classifies error, warning, success, info, and neutral Indonesian messages accurately', () => {
    expect(classifyToastMessage('Gagal menyimpan: Periksa koneksi lalu coba lagi.')).toBe('error');
    expect(classifyToastMessage('Hasil transaksi belum konsisten. Pencatatan dikunci sampai data toko dimuat ulang.')).toBe('error');
    expect(classifyToastMessage('Sesi pemilik berakhir. Silakan masuk kembali.')).toBe('error');
    expect(classifyToastMessage('Jumlah rusak (15 pcs) melebihi stok tersedia (10 pcs).')).toBe('error');

    expect(classifyToastMessage('Isi total nota')).toBe('warning');
    expect(classifyToastMessage('Pilih barang terlebih dahulu.')).toBe('warning');
    expect(classifyToastMessage('Produk dengan nama tersebut sudah ada.')).toBe('warning');
    expect(classifyToastMessage('Tambahkan barang dulu lewat tombol + Produk.')).toBe('warning');
    expect(classifyToastMessage('Belum ada item sisa fisik yang diisi untuk disimpan.')).toBe('warning');
    expect(classifyToastMessage('Tanggal nota belanja berada di periode yang sudah ditutup. Pilih tanggal lain.')).toBe('warning');
    expect(classifyToastMessage('Stok Mie Suksess masih 0 pcs.')).toBe('warning');
    expect(classifyToastMessage('Transaksi belum tercatat di server. Data terbaru sudah dimuat; periksa lalu coba lagi.')).toBe('warning');

    expect(classifyToastMessage('Data contoh 1 minggu (25 barang) berhasil dimuat!')).toBe('success');
    expect(classifyToastMessage('3 belanja tersimpan · +24 pcs')).toBe('success');
    expect(classifyToastMessage('Indomie Goreng (+40 pcs) ditambahkan ke keranjang.')).toBe('success');
    expect(classifyToastMessage('Data toko diperbarui')).toBe('success');
    expect(classifyToastMessage('2 cek stok diurungkan.')).toBe('success');
    expect(classifyToastMessage('Ringkasan laporan disalin')).toBe('success');
    expect(classifyToastMessage('Nominal setoran direset ke Rp 0')).toBe('success');

    expect(classifyToastMessage('Kembali ke waktu LIVE (Sekarang)')).toBe('info');
    expect(classifyToastMessage('Mode pilih aktif (Saltchees)')).toBe('info');
    expect(classifyToastMessage('Sesi pemilik ditutup')).toBe('info');
    expect(classifyToastMessage('Foto sementara dibuang dari memori.')).toBe('info');

    expect(classifyToastMessage('Catatan baru dibuka')).toBe('neutral');
  });

  it('assigns adaptive reading durations, syncs TTL CSS variable, and handles sticky durations', () => {
    showSakalaToast('Catatan pengeluaran tersimpan.');
    expect(sonnerMocks.toast.success).toHaveBeenLastCalledWith(
      'Catatan pengeluaran tersimpan.',
      expect.objectContaining({
        duration: 2800,
        style: expect.objectContaining({ '--sakala-toast-ttl': '2800ms' }),
      }),
    );

    showSakalaToast('Item dihapus.', {
      tone: 'success',
      action: { label: 'Undo', onClick: vi.fn() },
    });
    expect(sonnerMocks.toast.success).toHaveBeenLastCalledWith(
      'Item dihapus.',
      expect.objectContaining({
        duration: 5500,
        style: expect.objectContaining({ '--sakala-toast-ttl': '5500ms' }),
      }),
    );

    showSakalaToast('Isi total nota');
    expect(sonnerMocks.toast.warning).toHaveBeenLastCalledWith(
      'Isi total nota',
      expect.objectContaining({
        duration: 4600,
        style: expect.objectContaining({ '--sakala-toast-ttl': '4600ms' }),
      }),
    );

    showSakalaToast('Gagal menyimpan transaksi.');
    expect(sonnerMocks.toast.error).toHaveBeenLastCalledWith(
      'Gagal menyimpan transaksi.',
      expect.objectContaining({
        duration: 5400,
        style: expect.objectContaining({ '--sakala-toast-ttl': '5400ms' }),
      }),
    );

    showSakalaToast('Kembali ke waktu LIVE (Sekarang)', { tone: 'info' });
    expect(sonnerMocks.toast.info).toHaveBeenLastCalledWith(
      'Kembali ke waktu LIVE (Sekarang)',
      expect.objectContaining({
        duration: 3200,
        style: expect.objectContaining({ '--sakala-toast-ttl': '3200ms' }),
      }),
    );

    showSakalaToast('Menunggu sinkronisasi penuh', { tone: 'info', duration: Infinity });
    expect(sonnerMocks.toast.info).toHaveBeenLastCalledWith(
      'Menunggu sinkronisasi penuh',
      expect.objectContaining({
        duration: Infinity,
        className: 'sakala-toast-sticky',
      }),
    );
  });

  it('reuses the same toast id within the 1200ms anti-spam dedupe window', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T08:00:00Z'));

    showSakalaToast('Isi total nota');
    const firstId = (sonnerMocks.toast.warning.mock.calls[0] as unknown[])[1] as { id: string };

    vi.advanceTimersByTime(400);
    showSakalaToast('Isi total nota');
    const secondId = (sonnerMocks.toast.warning.mock.calls[1] as unknown[])[1] as { id: string };
    expect(secondId.id).toBe(firstId.id);

    vi.advanceTimersByTime(1500);
    showSakalaToast('Isi total nota');
    const thirdId = (sonnerMocks.toast.warning.mock.calls[2] as unknown[])[1] as { id: string };
    expect(thirdId.id).not.toBe(firstId.id);

    vi.useRealTimers();
  });
});
