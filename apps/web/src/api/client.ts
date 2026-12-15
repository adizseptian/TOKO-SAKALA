import { LedgerEventSchema } from "@/domain/eventMapper";
import type { ReceiptOcrRawResponse } from "@/utils/receiptParser";
import {
  ApiError,
  apiRequest,
  checkOwnerSession,
  checkOwnerSessionStatus,
  createOwnerSession,
  endOwnerSession,
  type RequestOptions,
} from "./authClient";

export {
  ApiError,
  checkOwnerSession,
  checkOwnerSessionStatus,
  createOwnerSession,
  endOwnerSession,
  type RequestOptions,
};

export interface ApiEvent {
  id: string;
  seq: number;
  kind: string;
  occurred_at: string | null;
  occurred_precision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  recorded_at: string;
  payload: Record<string, unknown>;
  payload_sha256?: string | null;
  supersedes_event_id: string | null;
  idempotency_key: string;
}
export interface ApiEventPage {
  events: ApiEvent[];
  nextAfterSeq: number;
}

const request = apiRequest;

const inflightReadEvents = new Map<number, Promise<ApiEvent[]>>();

/** Reads every page. Stops only when the server returns a short page. */
export async function readEvents(afterSeq = 0): Promise<ApiEvent[]> {
  const existing = inflightReadEvents.get(afterSeq);
  if (existing) return existing;

  const promise = (async () => {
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
  })().finally(() => {
    inflightReadEvents.delete(afterSeq);
  });

  inflightReadEvents.set(afterSeq, promise);
  return promise;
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

export type ServerReceiptOcrPayload =
  | {
      mode: "image";
      mimeType: "image/webp" | "image/jpeg" | "image/png";
      imageBase64: string;
      tiles?: Array<{ mimeType: "image/webp" | "image/jpeg" | "image/png"; imageBase64: string }>;
      catalogNames?: string[];
    }
  | {
      mode: "text";
      text: string;
      catalogNames?: string[];
    };

export async function scanReceiptViaServer(
  payload: ServerReceiptOcrPayload,
): Promise<ReceiptOcrRawResponse> {
  return request<ReceiptOcrRawResponse>("/api/receipt-ocr", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 35_000,
  });
}

