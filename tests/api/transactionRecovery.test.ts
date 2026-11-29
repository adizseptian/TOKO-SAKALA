import { describe, expect, it } from "vitest";
import { classifyTransactionRecovery } from "@/api/transactionRecovery";

const pending = [
  { id: "purchase:1:hash1", kind: "purchase", idempotencyKey: "ts:hash1" },
  { id: "expense:2:hash2", kind: "expense", idempotencyKey: "ts:hash2" },
];

describe("ambiguous transaction write recovery", () => {
  it("confirms commit only when every event matches its ID, kind and idempotency key", () => {
    const persisted = [
      { id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1" },
      { id: "expense:2:hash2", kind: "expense", idempotency_key: "ts:hash2" },
    ];
    expect(classifyTransactionRecovery(pending, persisted)).toBe("COMMITTED");
  });

  it("confirms no commit when none of the attempted events is in the ledger", () => {
    expect(classifyTransactionRecovery(pending, [])).toBe("NOT_COMMITTED");
  });

  it("never treats a partial batch as a successful commit", () => {
    const persisted = [
      { id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1" },
    ];
    expect(classifyTransactionRecovery(pending, persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("detects an idempotency key reused by a different event", () => {
    const persisted = [
      { id: "purchase:other:hash", kind: "purchase", idempotency_key: "ts:hash1" },
    ];
    expect(classifyTransactionRecovery([pending[0]], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("does not confirm the same event ID with a changed kind", () => {
    const persisted = [
      { id: "purchase:1:hash1", kind: "expense", idempotency_key: "ts:hash1" },
    ];
    expect(classifyTransactionRecovery([pending[0]], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });
});
