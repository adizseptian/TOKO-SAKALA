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
    typeof rawCode === "string" &&
    rawCode.length > 0 &&
    rawCode.length <= 64 &&
    /^[A-Z0-9_]+$/.test(rawCode)
      ? rawCode
      : "UNCLASSIFIED_ERROR";

  return { httpStatus, errorCode };
}
