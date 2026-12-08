export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, signal: externalSignal, headers, ...restInit } = init;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = timeoutMs > 0
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : null;

  try {
    const response = await fetch(path, {
      ...restInit,
      signal: controller.signal,
      credentials: "same-origin",
      headers: { "content-type": "application/json", ...headers },
    });
    const body = await response.json().catch(() => ({ ok: false, error: "INVALID_SERVER_RESPONSE" }));
    if (!response.ok || body.ok === false) throw new ApiError(response.status, body.error || "REQUEST_FAILED");
    return body as T;
  } catch (error) {
    if (timedOut) {
      throw new ApiError(408, "REQUEST_TIMEOUT");
    }
    throw error;
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

export async function createOwnerSession(apiKey: string): Promise<void> {
  await apiRequest("/api/auth/session", { method: "POST", body: JSON.stringify({ apiKey }) });
}

let inflightSessionStatus: Promise<{ ok: boolean; previewMode: boolean }> | null = null;

export async function checkOwnerSessionStatus(): Promise<{ ok: boolean; previewMode: boolean }> {
  if (inflightSessionStatus) return inflightSessionStatus;
  inflightSessionStatus = (async () => {
    try {
      const result = await apiRequest<{ ok: boolean; previewMode?: boolean }>("/api/auth/session");
      return { ok: Boolean(result.ok), previewMode: Boolean(result.previewMode) };
    } catch {
      return { ok: false, previewMode: false };
    } finally {
      inflightSessionStatus = null;
    }
  })();
  return inflightSessionStatus;
}

export async function checkOwnerSession(): Promise<boolean> {
  const status = await checkOwnerSessionStatus();
  return status.ok;
}

export async function endOwnerSession(): Promise<void> {
  await apiRequest("/api/auth/session", { method: "DELETE" });
}
