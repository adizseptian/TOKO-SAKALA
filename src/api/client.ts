export interface ApiEvent {
  id: string; seq: number; kind: string; occurred_at: string | null;
  occurred_precision: string; recorded_at: string; payload: Record<string, unknown>;
  supersedes_event_id: string | null;
}
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}
const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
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
export async function checkOwnerSession(): Promise<boolean> {
  try { const result = await request<{ok:boolean}>("/api/auth/session"); return result.ok; }
  catch { return false; }
}
export async function endOwnerSession(): Promise<void> {
  await request("/api/auth/session", { method: "DELETE" });
}
export async function readEvents(afterSeq = 0): Promise<ApiEvent[]> {
  const result = await request<{events:ApiEvent[];nextAfterSeq:number}>(`/api/v1/events?afterSeq=${afterSeq}&limit=500`);
  return result.events;
}
export async function appendEvent(input: {
  id?: string; kind: string; occurredAt: string; occurredPrecision?: "INSTANT"|"DATE_ONLY"|"KNOWN_INTERVAL";
  idempotencyKey: string; payload: Record<string, unknown>; supersedesEventId?: string | null;
}): Promise<{event:ApiEvent;duplicate?:boolean}> {
  return request("/api/v1/events", { method: "POST", body: JSON.stringify(input) });
}
