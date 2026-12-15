import { createHash } from "node:crypto";
import { z } from "zod";

const objectId = z.string().regex(/^[a-f0-9]{24}$/);
const common = { organizationId: objectId, mode: z.enum(["test", "production"]), requestId: objectId, reason: z.string().trim().min(5).max(300) };
export const financialOperation = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("refund"), paymentId: objectId, amountCents: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict(),
  z.object({ ...common, action: z.enum(["credit_grant", "credit_revoke"]), credits: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict(),
]);
export type FinancialOperation = z.infer<typeof financialOperation>;
export const ADMIN_FINANCIAL_PROOF_MS = 5 * 60 * 1000;

/** Canonical, versioned digest of the server-validated operation; never trust a digest supplied by the client. */
export function financialOperationHash(raw: FinancialOperation) {
  const operation = financialOperation.parse(raw);
  const target = operation.action === "refund"
    ? [operation.paymentId, operation.amountCents]
    : [operation.credits];
  return createHash("sha256").update(JSON.stringify([
    "conviteplus:admin-financial-operation:v1", operation.action, operation.organizationId,
    operation.mode, operation.requestId, operation.reason, ...target,
  ])).digest("hex");
}
