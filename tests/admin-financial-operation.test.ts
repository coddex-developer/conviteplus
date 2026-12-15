import { describe, expect, it } from "vitest";
import { ADMIN_FINANCIAL_PROOF_MS, financialOperation, financialOperationHash, type FinancialOperation } from "../lib/admin-financial-operation";

const operation = { action: "refund", organizationId: "1".repeat(24), paymentId: "2".repeat(24), requestId: "3".repeat(24), mode: "test", amountCents: 2500, reason: "Solicitação de reembolso" } as const;

describe("admin financial operation binding", () => {
  it("is stable and limits proof lifetime", () => {
    expect(financialOperationHash(operation)).toEqual(financialOperationHash({ ...operation }));
    expect(ADMIN_FINANCIAL_PROOF_MS).toBe(300000);
  });
  it("binds the target, amount, organization, environment, request and reason", () => {
    const variations: FinancialOperation[] = [
      { ...operation, amountCents: 2501 }, { ...operation, paymentId: "4".repeat(24) },
      { ...operation, organizationId: "5".repeat(24) }, { ...operation, mode: "production" },
      { ...operation, requestId: "6".repeat(24) }, { ...operation, reason: "Outro motivo registrado" },
      { action: "credit_grant", organizationId: operation.organizationId, requestId: operation.requestId, mode: operation.mode, credits: 2500, reason: operation.reason },
    ];
    for (const item of variations) expect(financialOperationHash(item)).not.toEqual(financialOperationHash(operation));
  });
  it("rejects invalid and ambiguous amounts", () => {
    for (const amountCents of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) expect(financialOperation.safeParse({ ...operation, amountCents }).success).toBe(false);
    expect(financialOperation.safeParse({ ...operation, credits: 10 }).success).toBe(false);
  });
});
