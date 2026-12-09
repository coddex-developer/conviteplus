import type { OrganizerFinancialMfaProof } from "@/lib/organizer-financial-mfa";

/** A server-produced proof may only authorize this actor, organization and bounded time window. */
export function financialProofMatches(proof: OrganizerFinancialMfaProof | undefined, scope: { userId: unknown; organizationId: unknown }, now = Date.now()) {
  return Boolean(proof && proof.subjectId === String(scope.userId) && proof.organizationId === String(scope.organizationId)
    && /^[a-f0-9]{24}$/i.test(proof.sessionId) && /^[a-f0-9]{64}$/.test(proof.factorVersion)
    && Number.isFinite(proof.verifiedAt.getTime()) && proof.verifiedAt.getTime() <= now
    && proof.verifiedUntil.getTime() === proof.verifiedAt.getTime() + 15 * 60_000 && proof.verifiedUntil.getTime() > now);
}

/** Legacy authorizations stay valid. New HTTP authorizations always use v2 and retain evidence of consent. */
export function durableRefundAuthorizationFilter() {
  return { $or: [
    { autoRefundsAuthorizationVersion: { $exists: false } },
    { autoRefundsAuthorizationVersion: 2, autoRefundsMfaVersion: { $regex: /^[a-f0-9]{64}$/ }, autoRefundsMfaSessionId: { $type: "objectId" },
      autoRefundsMfaVerifiedAt: { $type: "date" }, $expr: { $and: [
        { $gte: ["$autoRefundsAuthorizedAt", "$autoRefundsMfaVerifiedAt"] },
        { $lt: [{ $subtract: ["$autoRefundsAuthorizedAt", "$autoRefundsMfaVerifiedAt"] }, 15 * 60_000] },
      ] } },
  ] };
}
