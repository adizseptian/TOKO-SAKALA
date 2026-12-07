export type TransactionDiagnosticOutcome =
  | "IN_PROGRESS"
  | "SAVED"
  | "CONFLICT"
  | "AUTH_REQUIRED"
  | "NOT_SAVED"
  | "RECOVERY_COMMITTED"
  | "RECOVERY_NOT_COMMITTED"
  | "REVIEW_REQUIRED"
  | "RECOVERY_FAILED"
  | "FAILED"
  | "BLOCKED";

export interface TransactionDiagnostic {
  at: string;
  durationMs: number;
  outcome: TransactionDiagnosticOutcome;
  stage: string;
  eventCount: number;
  expectedLastSeq: number | null;
  observedLastSeq: number | null;
  httpStatus: number | null;
  errorCode: string | null;
  summary: string;
}

const SAFE_ERROR_CODES = new Set([
  "CLIENT_OFFLINE",
  "SERVER_DATA_NOT_READY",
  "STALE_LOCAL_SEQUENCE",
  "LEDGER_READBACK_MISSING",
  "LEDGER_READBACK_CONFLICT",
  "LEDGER_PARTIAL_OR_CONFLICT",
  "INVALID_EVENT_PAGE",
  "INVALID_EVENT_SEQUENCE",
  "INVALID_EVENT_CURSOR",
  "EVENT_CURSOR_DID_NOT_ADVANCE",
  "REQUEST_FAILED",
  "REQUEST_TIMEOUT",
  "INVALID_SERVER_RESPONSE",
  "DATABASE_NOT_CONFIGURED",
  "DATABASE_OPERATION_FAILED",
  "DATABASE_UNAVAILABLE",
  "DUPLICATE_EVENT_ID_IN_BATCH",
  "DUPLICATE_IDEMPOTENCY_KEY_IN_BATCH",
  "EVENT_ID_ALREADY_EXISTS",
  "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD",
  "INVALID_DATABASE_APPEND_RESULT",
  "INVALID_DATABASE_BATCH_RESULT",
  "INVALID_JSON",
  "INVALID_OWNER_CREDENTIALS",
  "INVALID_PAGINATION",
  "METHOD_NOT_ALLOWED",
  "NOT_FOUND",
  "ORIGIN_NOT_ALLOWED",
  "OWNER_AUTH_NOT_CONFIGURED",
  "OWNER_SESSION_REQUIRED",
  "PAYLOAD_TOO_LARGE",
  "PREVIEW_DATABASE_ISOLATION_REQUIRED",
  "SEQUENCE_CONFLICT",
  "STORE_NOT_INITIALIZED",
  "VALIDATION_FAILED",
]);

export interface SafeTransactionFailure {
  httpStatus: number | null;
  errorCode: string;
}

/**
 * Keep diagnostics useful without retaining raw messages, URLs, tokens,
 * event IDs, idempotency keys, product descriptions, or transaction payloads.
 */
export function sanitizeTransactionFailure(error: unknown): SafeTransactionFailure {
  if (typeof error !== "object" || error === null) {
    return { httpStatus: null, errorCode: "UNCLASSIFIED_ERROR" };
  }

  const candidate = error as { status?: unknown; code?: unknown };
  const httpStatus =
    typeof candidate.status === "number" &&
    Number.isInteger(candidate.status) &&
    candidate.status >= 100 &&
    candidate.status <= 599
      ? candidate.status
      : null;

  const rawCode = candidate.code;
  const errorCode =
    typeof rawCode === "string" && SAFE_ERROR_CODES.has(rawCode)
      ? rawCode
      : "UNCLASSIFIED_ERROR";

  return { httpStatus, errorCode };
}
