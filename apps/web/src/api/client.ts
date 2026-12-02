import { LedgerEventSchema } from "@/domain/eventMapper";
export interface ApiEvent {
  id: string;
  seq: number;
  kind: string;
  occurred_at: string | null;
  occurred_precision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  recorded_at: string;
  payload: Record<string, unknown>;
  supersedes_event_id: string | null;
  idempotency_key: string;
}
export interface ApiEventPage {
  events: ApiEvent[];
  nextAfterSeq: number;
}
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init, credentials: "same-origin",
    headers: { "content-type": "application/json", ...init.headers },
  });
  const body = await response.json().catch(() => ({ ok: false, error: "INVALID_SERVER_RESPONSE" }));
  if (!response.ok || body.ok === false) throw new ApiError(response.status, body.error || "REQUEST_FAILED");
  return body as T;
}
export async function createOwnerSession(apiKey: string): Promise<void> {
  await request("/api/auth/session", { method: "POST", body: JSON.stringify({ apiKey }) });
}
export async function checkOwnerSessionStatus(): Promise<{ ok: boolean; previewMode: boolean }> {
  try {
    const result = await request<{ ok: boolean; previewMode?: boolean }>("/api/auth/session");
    return { ok: Boolean(result.ok), previewMode: Boolean(result.previewMode) };
  } catch {
    return { ok: false, previewMode: false };
  }
}
export async function checkOwnerSession(): Promise<boolean> {
  const status = await checkOwnerSessionStatus();
  return status.ok;
}
export async function endOwnerSession(): Promise<void> {
  await request("/api/auth/session", { method: "DELETE" });
}
/** Reads every page. Stops only when the server returns a short page. */
export async function readEvents(afterSeq = 0): Promise<ApiEvent[]> {
  const all: ApiEvent[] = [];
  let cursor = afterSeq;
  for (;;) {
    const page = await request<ApiEventPage>(`/api/v1/events?afterSeq=${cursor}&limit=500`);
    if (!Array.isArray(page.events)) throw new ApiError(502, "INVALID_EVENT_PAGE");
    const events = page.events.map(event => {
      const seq = Number(event.seq);
      if (!Number.isSafeInteger(seq) || seq < 1) throw new ApiError(502, "INVALID_EVENT_SEQUENCE");
      return { ...event, seq };
    });
    const nextAfterSeq = Number(page.nextAfterSeq);
    if (!Number.isSafeInteger(nextAfterSeq) || nextAfterSeq < cursor) {
      throw new ApiError(502, "INVALID_EVENT_CURSOR");
    }
    if (events.length) {
      const lastSeq = events[events.length - 1].seq;
      if (lastSeq <= cursor || nextAfterSeq < lastSeq) {
        throw new ApiError(502, "EVENT_CURSOR_DID_NOT_ADVANCE");
      }
      all.push(...events);
      cursor = nextAfterSeq;
    }
    if (page.events.length < 500) return all;
  }
}
export interface BatchEventInput {
  id: string;
  kind: string;
  occurredAt: string | null;
  occurredPrecision: "INSTANT"|"DATE_ONLY"|"KNOWN_INTERVAL"|"NOT_APPLICABLE";
  idempotencyKey: string;
  payload: Record<string, unknown>;
  supersedesEventId?: string | null;
}
export async function appendEventsBatch(expectedLastSeq: number, events: BatchEventInput[]): Promise<{events:ApiEvent[];duplicate:boolean;lastSeq:number}> {
  return request("/api/v1/events/batch", {
    method: "POST",
    body: JSON.stringify({ expectedLastSeq, events }),
  });
}
export async function appendEvent(input: BatchEventInput): Promise<{event:ApiEvent;duplicate?:boolean}> {
  return request("/api/v1/events", { method: "POST", body: JSON.stringify(input) });
}

/** Converts Node API/PostgreSQL snake_case event rows to the mapper's domain shape. */
export function toLedgerEvent(event: ApiEvent) {
  return LedgerEventSchema.parse({
    id: event.id,
    seq: event.seq,
    kind: event.kind,
    occurredAt: event.occurred_at,
    occurredPrecision: event.occurred_precision,
    recordedAt: event.recorded_at,
    payload: event.payload,
    idempotencyKey: event.idempotency_key,
    supersedesEventId: event.supersedes_event_id,
  });
}


export async function checkApiHealth(): Promise<boolean> {
  try { const result = await request<{ok:boolean}>("/api/health"); return result.ok; }
  catch { return false; }
}
export async function checkApiReady(): Promise<boolean> {
  try { const result = await request<{ok:boolean}>("/api/ready"); return result.ok; }
  catch { return false; }
}
