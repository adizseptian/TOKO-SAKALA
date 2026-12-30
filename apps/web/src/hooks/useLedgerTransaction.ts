import { useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  readEvents,
  appendEventsBatch,
  toLedgerEvent,
  ApiError,
  type ApiEvent,
} from '@/api/client';
import {
  classifyTransactionRecovery,
  type PendingTransactionEvent,
} from '@/api/transactionRecovery';
import {
  sanitizeTransactionFailure,
  type TransactionDiagnostic,
  type TransactionDiagnosticOutcome,
} from '@/api/transactionDiagnostics';
import {
  payloadToEvents,
  eventsToPayload,
  prepareEventsForAppend,
} from '@/domain/eventMapper';
import { TOKO_LEDGER_QUERY_KEY } from '@/lib/queryClient';
import { createDefaultPayload, type TokoSakalaPayload } from '@/storage';

export interface LedgerSyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export function mergeIncrementalEvents(
  base: readonly ApiEvent[],
  incoming: readonly ApiEvent[]
): ApiEvent[] {
  if (incoming.length === 0) return base as ApiEvent[];
  const bySeq = new Map<number, ApiEvent>();
  for (const event of base) bySeq.set(Number(event.seq), event);
  for (const event of incoming) bySeq.set(Number(event.seq), event);
  return Array.from(bySeq.values()).sort((a, b) => Number(a.seq) - Number(b.seq));
}

export async function fetchAuthoritativeSnapshot(): Promise<{
  payload: TokoSakalaPayload;
  lastSeq: number;
  events: ApiEvent[];
}> {
  const remote = await readEvents();
  return {
    payload: eventsToPayload(remote.map(toLedgerEvent)),
    lastSeq: remote.reduce((max, event) => Math.max(max, Number(event.seq)), 0),
    events: remote,
  };
}

export interface UseLedgerTransactionParams {
  serverDataLoaded: boolean;
  docPayloadRef: MutableRefObject<TokoSakalaPayload>;
  ledgerEventsRef: MutableRefObject<ApiEvent[]>;
  lastLoadedSeqRef: MutableRefObject<number>;
  setDocPayload: Dispatch<SetStateAction<TokoSakalaPayload>>;
  setLedgerEvents: Dispatch<SetStateAction<ApiEvent[]>>;
  setLastLoadedSeq: Dispatch<SetStateAction<number>>;
  setServerDataLoaded: Dispatch<SetStateAction<boolean>>;
  setOwnerAuthenticated: Dispatch<SetStateAction<boolean>>;
  setOwnerAuthError: Dispatch<SetStateAction<string | null>>;
  setSyncStatus: Dispatch<SetStateAction<LedgerSyncStatus>>;
  setLastTransactionDiagnostic: Dispatch<SetStateAction<TransactionDiagnostic | null>>;
  showToast: (msg: string) => void;
}

export function useLedgerTransaction({
  serverDataLoaded,
  docPayloadRef,
  ledgerEventsRef,
  lastLoadedSeqRef,
  setDocPayload,
  setLedgerEvents,
  setLastLoadedSeq,
  setServerDataLoaded,
  setOwnerAuthenticated,
  setOwnerAuthError,
  setSyncStatus,
  setLastTransactionDiagnostic,
  showToast,
}: UseLedgerTransactionParams) {
  const queryClient = useQueryClient();
  const isSavingRef = useRef(false);

  const executeSaveTransaction = async (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ): Promise<boolean> => {
    if (isSavingRef.current) {
      return false;
    }

    const activeSeq = lastLoadedSeqRef.current;
    const activePayload = docPayloadRef.current;
    const startedAt = Date.now();
    let stage = 'Pemeriksaan awal';
    let expectedSeq: number | null = activeSeq;
    let observedSeq: number | null = null;
    let eventCount = 0;
    let attemptedEvents: PendingTransactionEvent[] = [];
    let appendAttempted = false;

    const finishDiagnostic = (
      outcome: TransactionDiagnosticOutcome,
      summary: string,
      failure?: { httpStatus: number | null; errorCode: string } | null
    ) => {
      setLastTransactionDiagnostic({
        at: new Date().toISOString(),
        durationMs: Math.max(0, Date.now() - startedAt),
        outcome,
        stage,
        eventCount,
        expectedLastSeq: expectedSeq,
        observedLastSeq: observedSeq,
        httpStatus: failure?.httpStatus ?? null,
        errorCode: failure?.errorCode ?? null,
        summary,
      });
    };

    if (!navigator.onLine) {
      finishDiagnostic('BLOCKED', 'Tidak ada koneksi internet. Tidak ada permintaan simpan yang dikirim.', {
        httpStatus: null,
        errorCode: 'CLIENT_OFFLINE',
      });
      showToast('Tidak ada koneksi internet. Transaksi belum disimpan.');
      return false;
    }
    if (!serverDataLoaded) {
      finishDiagnostic('BLOCKED', 'Data server belum siap. Tidak ada permintaan simpan yang dikirim.', {
        httpStatus: null,
        errorCode: 'SERVER_DATA_NOT_READY',
      });
      showToast('Data toko belum siap. Coba lagi.');
      return false;
    }

    isSavingRef.current = true;
    finishDiagnostic('IN_PROGRESS', 'Memeriksa data toko terbaru sebelum menyimpan.');
    setSyncStatus((s) => ({ ...s, isSyncing: true, lastError: null }));

    // 0ms Optimistic UI via TanStack Query cache & React state before Neon append settles
    const previousCacheSnapshot = queryClient.getQueryData<{
      payload: TokoSakalaPayload;
      lastSeq: number;
      events: ApiEvent[];
    }>(TOKO_LEDGER_QUERY_KEY);
    void queryClient.cancelQueries({ queryKey: TOKO_LEDGER_QUERY_KEY });
    queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
      payload: nextPayload,
      lastSeq: activeSeq,
      events: ledgerEventsRef.current,
    });
    setDocPayload(nextPayload);

    try {
      stage = 'Memuat data toko';
      const baseEvents = ledgerEventsRef.current;
      const deltaBefore = await readEvents(activeSeq);
      const remote = mergeIncrementalEvents(baseEvents, deltaBefore);
      const remoteLastSeq = remote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = remoteLastSeq;

      stage = 'Membandingkan versi data';
      if (remoteLastSeq !== activeSeq) {
        const latestPayload = eventsToPayload(remote.map(toLedgerEvent));
        docPayloadRef.current = latestPayload;
        ledgerEventsRef.current = remote;
        lastLoadedSeqRef.current = remoteLastSeq;
        queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
          payload: latestPayload,
          lastSeq: remoteLastSeq,
          events: remote,
        });
        setDocPayload(latestPayload);
        setLedgerEvents(remote);
        setLastLoadedSeq(remoteLastSeq);
        setSyncStatus((s) => ({
          ...s,
          isSyncing: false,
          lastSyncedAt: new Date().toISOString(),
          lastError: 'Data berubah dari perangkat lain',
        }));
        finishDiagnostic('CONFLICT', 'Ada catatan baru dari perangkat lain. Data terbaru dimuat; silakan ulangi simpan.', {
          httpStatus: null,
          errorCode: 'STALE_LOCAL_SEQUENCE',
        });
        showToast('Data berubah dari perangkat lain. Data terbaru dimuat; periksa lalu ulangi tindakan.');
        return false;
      }

      stage = 'Menyiapkan catatan transaksi';
      const outgoing = prepareEventsForAppend(
        payloadToEvents(nextPayload, activePayload),
        remote.map(toLedgerEvent)
      );
      eventCount = outgoing.length;
      expectedSeq = activeSeq;

      if (outgoing.length > 0) {
        attemptedEvents = outgoing.map((event) => ({
          id: event.id,
          kind: event.kind,
          idempotencyKey: event.idempotencyKey,
          occurredAt: event.occurredAt,
          payload: event.payload,
          supersedesEventId: event.supersedesEventId ?? null,
        }));
        stage = 'Menyimpan catatan ke server';
        appendAttempted = true;
        await appendEventsBatch(
          activeSeq,
          outgoing.map((event) => ({
            id: event.id,
            kind: event.kind,
            occurredAt: event.occurredAt,
            occurredPrecision:
              event.occurredPrecision ?? (event.occurredAt === null ? 'NOT_APPLICABLE' : 'INSTANT'),
            idempotencyKey: event.idempotencyKey,
            payload: event.payload,
            supersedesEventId: event.supersedesEventId ?? null,
          }))
        );
      }

      stage = 'Memastikan catatan tersimpan';
      const deltaAfter = await readEvents(activeSeq);
      const verifiedRemote = mergeIncrementalEvents(remote, deltaAfter);
      const verification =
        attemptedEvents.length > 0
          ? classifyTransactionRecovery(attemptedEvents, verifiedRemote)
          : 'COMMITTED';
      const verifiedPayload = eventsToPayload(verifiedRemote.map(toLedgerEvent));
      const verifiedLastSeq = verifiedRemote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = verifiedLastSeq;
      docPayloadRef.current = verifiedPayload;
      ledgerEventsRef.current = verifiedRemote;
      lastLoadedSeqRef.current = verifiedLastSeq;
      queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
        payload: verifiedPayload,
        lastSeq: verifiedLastSeq,
        events: verifiedRemote,
      });
      setDocPayload(verifiedPayload);
      setLedgerEvents(verifiedRemote);
      setLastLoadedSeq(verifiedLastSeq);
      setSyncStatus((s) => ({
        ...s,
        isSyncing: false,
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
      }));

      if (verification === 'COMMITTED') {
        finishDiagnostic('SAVED', 'Semua catatan tersimpan dan cocok dengan data toko.', null);
        if (!options?.skipToast) {
          showToast(`${successTitle} tersimpan dan terverifikasi.`);
        }
        return true;
      }

      setServerDataLoaded(false);
      setOwnerAuthenticated(false);
      setOwnerAuthError('Catatan belum cocok dengan data toko di server. Masuk kembali untuk memuat data terbaru.');
      setSyncStatus((s) => ({ ...s, isSyncing: false, lastError: 'Hasil transaksi perlu rekonsiliasi' }));
      if (verification === 'NOT_COMMITTED') {
        finishDiagnostic(
          'NOT_SAVED',
          'Catatan baru belum ditemukan di server. Pencatatan dikunci sampai data toko dimuat ulang.',
          {
            httpStatus: null,
            errorCode: 'LEDGER_READBACK_MISSING',
          }
        );
      } else {
        finishDiagnostic(
          'REVIEW_REQUIRED',
          'Sebagian catatan belum lengkap. Pencatatan dikunci sementara untuk mencegah data ganda.',
          {
            httpStatus: null,
            errorCode: 'LEDGER_READBACK_CONFLICT',
          }
        );
      }
      showToast('Hasil transaksi belum konsisten. Pencatatan dikunci sampai data toko dimuat ulang.');
      return false;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'OWNER_SESSION_REQUIRED') {
        stage = 'Memeriksa sesi pemilik';
        setOwnerAuthenticated(false);
        setServerDataLoaded(false);
        setDocPayload(createDefaultPayload());
        setLedgerEvents([]);
        setLastLoadedSeq(0);
        setOwnerAuthError('Sesi pemilik berakhir. Masuk kembali untuk melanjutkan.');
        setSyncStatus((s) => ({ ...s, isSyncing: false, lastError: 'Sesi pemilik berakhir' }));
        finishDiagnostic(
          'AUTH_REQUIRED',
          'Sesi pemilik berakhir. Data bisnis tidak lagi dapat diakses.',
          sanitizeTransactionFailure(error)
        );
        showToast('Sesi pemilik berakhir. Silakan masuk kembali.');
        return false;
      }

      if (error instanceof ApiError && error.status === 409 && error.code === 'SEQUENCE_CONFLICT') {
        stage = 'Memuat ulang data terbaru';
        try {
          const deltaLatest = await readEvents(activeSeq);
          const latest = mergeIncrementalEvents(ledgerEventsRef.current, deltaLatest);
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          const latestPayload = eventsToPayload(latest.map(toLedgerEvent));
          docPayloadRef.current = latestPayload;
          ledgerEventsRef.current = latest;
          lastLoadedSeqRef.current = latestSeq;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
            payload: latestPayload,
            lastSeq: latestSeq,
            events: latest,
          });
          setDocPayload(latestPayload);
          setLedgerEvents(latest);
          setLastLoadedSeq(latestSeq);
          setSyncStatus((s) => ({
            ...s,
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
            lastError: 'Data berubah dari perangkat lain',
          }));
          finishDiagnostic(
            'CONFLICT',
            'Data di server sudah berubah dari perangkat lain. Data terbaru dimuat; silakan ulangi tindakan.',
            sanitizeTransactionFailure(error)
          );
          showToast('Data berubah dari perangkat lain. Data terbaru dimuat; periksa lalu ulangi tindakan.');
        } catch (reloadError) {
          setSyncStatus((s) => ({ ...s, isSyncing: false, lastError: 'Konflik data dan gagal memuat ulang' }));
          finishDiagnostic(
            'FAILED',
            'Data berubah dan gagal memuat ulang data toko terbaru.',
            sanitizeTransactionFailure(reloadError)
          );
          showToast('Terjadi konflik data. Muat ulang aplikasi sebelum mencoba lagi.');
        }
        return false;
      }

      if (appendAttempted) {
        stage = 'Memeriksa status simpan di server';
        try {
          const deltaLatest = await readEvents(activeSeq);
          const latest = mergeIncrementalEvents(ledgerEventsRef.current, deltaLatest);
          const recovery = classifyTransactionRecovery(attemptedEvents, latest);
          const latestPayload = eventsToPayload(latest.map(toLedgerEvent));
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          docPayloadRef.current = latestPayload;
          ledgerEventsRef.current = latest;
          lastLoadedSeqRef.current = latestSeq;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
            payload: latestPayload,
            lastSeq: latestSeq,
            events: latest,
          });
          setDocPayload(latestPayload);
          setLedgerEvents(latest);
          setLastLoadedSeq(latestSeq);
          setSyncStatus((s) => ({
            ...s,
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
            lastError: null,
          }));

          if (recovery === 'COMMITTED') {
            finishDiagnostic(
              'RECOVERY_COMMITTED',
              'Sinyal sempat putus, tetapi seluruh catatan sudah tersimpan di server.',
              sanitizeTransactionFailure(error)
            );
            showToast(`${successTitle} berhasil tersimpan.`);
            return true;
          }
          if (recovery === 'NOT_COMMITTED') {
            finishDiagnostic(
              'RECOVERY_NOT_COMMITTED',
              'Catatan belum masuk ke server. Data terbaru sudah dimuat; coba simpan lagi.',
              sanitizeTransactionFailure(error)
            );
            showToast('Transaksi belum tercatat di server. Data terbaru sudah dimuat; periksa lalu coba lagi.');
            return false;
          }

          setServerDataLoaded(false);
          setOwnerAuthenticated(false);
          setOwnerAuthError('Sebagian catatan belum cocok dengan data server. Masuk kembali untuk memuat data terbaru.');
          setSyncStatus((s) => ({ ...s, isSyncing: false, lastError: 'Hasil transaksi perlu rekonsiliasi' }));
          finishDiagnostic(
            'REVIEW_REQUIRED',
            'Sebagian catatan berbeda dengan data server. Pencatatan dikunci sementara.',
            {
              httpStatus: null,
              errorCode: 'LEDGER_PARTIAL_OR_CONFLICT',
            }
          );
          showToast('Hasil transaksi belum konsisten. Akses pencatatan dikunci sampai data server dimuat ulang.');
          return false;
        } catch (recoveryError) {
          setServerDataLoaded(false);
          setOwnerAuthenticated(false);
          setOwnerAuthError(
            'Hasil transaksi belum dapat diverifikasi. Masuk kembali setelah koneksi pulih agar data server dimuat ulang sebelum pencatatan dilanjutkan.'
          );
          setSyncStatus((s) => ({
            ...s,
            isSyncing: false,
            lastError: 'Hasil transaksi belum dapat diverifikasi',
          }));
          finishDiagnostic(
            'RECOVERY_FAILED',
            'Data toko tidak dapat dibaca setelah koneksi terganggu. Status simpan belum pasti.',
            sanitizeTransactionFailure(recoveryError)
          );
          showToast('Status transaksi belum dapat dipastikan. Pencatatan dikunci sementara; masuk kembali setelah koneksi pulih.');
          return false;
        }
      }

      if (previousCacheSnapshot) {
        queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, previousCacheSnapshot);
      }
      setDocPayload(activePayload);
      setSyncStatus((s) => ({ ...s, isSyncing: false, lastError: 'Perubahan belum tersimpan' }));
      finishDiagnostic(
        'FAILED',
        'Permintaan gagal sebelum simpan selesai. Tidak ada perubahan tersimpan.',
        sanitizeTransactionFailure(error)
      );
      const friendlyErrorMessage =
        error instanceof ApiError
          ? error.code === 'TS_CLOSED_PERIOD_MUTATION_BLOCKED'
            ? 'Transaksi masuk dalam periode terkunci. Pilih tanggal periode berjalan atau gunakan Koreksi Catatan di menu Laporan.'
            : error.code === 'TS_CLOSED_PERIOD_OVERLAP'
            ? 'Rentang periode bertumpang-tindih dengan periode terkunci lain.'
            : error.code === 'TS_CLOSED_PERIOD_INVALID_RANGE' || error.code === 'TS_CLOSED_PERIOD_INVALID'
            ? 'Rentang waktu tutup periode belum valid.'
            : error.code === 'TS_CLOSED_PERIOD_IMMUTABLE'
            ? 'Snapshot periode yang sudah ditutup bersifat permanen.'
            : error.code.startsWith('TS_CORRECTION_')
            ? 'Referensi sumber koreksi belum lengkap atau sudah tidak aktif.'
            : error.message
          : error instanceof Error
          ? error.message
          : 'Periksa koneksi lalu coba lagi.';
      showToast(`Gagal menyimpan: ${friendlyErrorMessage}`);
      return false;
    } finally {
      isSavingRef.current = false;
    }
  };

  return { executeSaveTransaction };
}
