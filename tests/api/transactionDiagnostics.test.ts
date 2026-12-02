import { describe, expect, it } from "vitest";
import { sanitizeTransactionFailure } from "../../apps/web/src/api/transactionDiagnostics";

describe("transaction diagnostics sanitization", () => {
  it("keeps a bounded API status and machine-readable code", () => {
    expect(sanitizeTransactionFailure({
      status: 409,
      code: "SEQUENCE_CONFLICT",
      message: "Sensitive free-form message must not be copied",
    })).toEqual({ httpStatus: 409, errorCode: "SEQUENCE_CONFLICT" });
  });

  it("drops raw messages, malformed codes, and invalid status values", () => {
    expect(sanitizeTransactionFailure({
      status: 9999,
      code: "database URL: postgres://private",
      message: "do not retain this",
    })).toEqual({ httpStatus: null, errorCode: "UNCLASSIFIED_ERROR" });
  });

  it("rejects arbitrary uppercase values that could be opaque secrets", () => {
    expect(sanitizeTransactionFailure({
      status: 503,
      code: "PRIVATE_ACCESS_TOKEN_12345",
    })).toEqual({
      httpStatus: 503,
      errorCode: "UNCLASSIFIED_ERROR",
    });
    expect(sanitizeTransactionFailure({
      status: 503,
      code: "DATABASE_OPERATION_FAILED",
    })).toEqual({
      httpStatus: 503,
      errorCode: "DATABASE_OPERATION_FAILED",
    });
  });

  it("handles primitive and absent errors safely", () => {
    expect(sanitizeTransactionFailure(null)).toEqual({
      httpStatus: null,
      errorCode: "UNCLASSIFIED_ERROR",
    });
    expect(sanitizeTransactionFailure("access token")).toEqual({
      httpStatus: null,
      errorCode: "UNCLASSIFIED_ERROR",
    });
  });
});
