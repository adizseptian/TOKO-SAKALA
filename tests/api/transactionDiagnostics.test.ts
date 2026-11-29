import { describe, expect, it } from "vitest";
import { sanitizeTransactionFailure } from "../../src/api/transactionDiagnostics";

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
