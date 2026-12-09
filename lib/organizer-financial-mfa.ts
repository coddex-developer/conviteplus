import { randomBytes } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { encryptAdminSecret, decryptAdminSecret } from "@/lib/admin-settings";
import { newTotpEnrollment, recoveryCodeHash, verifiedTotpStep } from "@/lib/admin-totp";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { issueSession, readSession } from "@/lib/session";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import { organizerMfaRetryAfter, recordOrganizerMfaFailure, type OrganizerMfaFailureState } from "@/lib/organizer-mfa-throttle";
import dbConnect from "@/lib/mongodb";
import OrganizerMfaDB from "@/models/OrganizerMfaDB";
import OrganizerMfaChallengeDB from "@/models/OrganizerMfaChallengeDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import SessionDB from "@/models/SessionDB";
import UserDB from "@/models/UserDB";

export const FINANCIAL_MFA_SECONDS = 15 * 60;
const ENROLLMENT_SECONDS = 5 * 60;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const MESSAGES = {
  UNAUTHORIZED: "Entre novamente para continuar.",
  PRIMARY_REAUTH_REQUIRED: "Entre novamente para confirmar sua identidade antes de configurar ou recuperar o autenticador.",
  MFA_ENROLLMENT_REQUIRED: "Ative o autenticador para autorizar operações financeiras.",
  MFA_REQUIRED: "Confirme o código do autenticador para autorizar esta operação financeira.",
  MFA_ALREADY_ENROLLED: "O autenticador já está cadastrado. Use um código de recuperação para substituí-lo.",
  MFA_INVALID: "Não foi possível confirmar o código. Confira o autenticador ou o código de recuperação e tente novamente.",
  MFA_RATE_LIMITED: "Muitas tentativas. Aguarde antes de tentar novamente.",
  MFA_UNAVAILABLE: "A verificação financeira está temporariamente indisponível. Tente novamente mais tarde.",
} as const;
type ErrorCode = keyof typeof MESSAGES;
export class OrganizerFinancialMfaError extends Error {
  constructor(public code: ErrorCode, public status: number, public retryAfterSeconds = 60) { super(MESSAGES[code]); }
}
export function organizerFinancialMfaError(error: unknown) {
  const failure = error instanceof OrganizerFinancialMfaError ? error : new OrganizerFinancialMfaError("MFA_UNAVAILABLE", 503);
  return NextResponse.json({ code: failure.code, message: failure.message }, {
    status: failure.status, headers: { ...PRIVATE_HEADERS, ...(failure.status === 429 ? { "Retry-After": String(failure.retryAfterSeconds) } : {}) },
  });
}
type SessionIdentity = NonNullable<Awaited<ReturnType<typeof readSession>>>;
type OrganizerScope = NonNullable<Awaited<ReturnType<typeof getOrganizerScope>>>;
type Context = { scope: OrganizerScope; identity: SessionIdentity };
type Factor = OrganizerMfaFailureState & {
  subjectId: Types.ObjectId; version: string; state: "active" | "recovering"; recoverySessionId?: Types.ObjectId;
  secretEncrypted: string; recoveryHashes: string[]; lastAcceptedStep: number;
};
type Challenge = {
  _id: Types.ObjectId; factorVersion: string; secretEncrypted: string; recoveryHashes: string[];
};
export type OrganizerFinancialMfaProof = {
  sessionId: string; subjectId: string; organizationId: string; factorVersion: string; verifiedAt: Date; verifiedUntil: Date;
};

function recent(value: Date | undefined, now = Date.now()) {
  const time = value?.getTime();
  return time !== undefined && Number.isFinite(time) && time <= now && now - time < FINANCIAL_MFA_SECONDS * 1000;
}
function primaryRequired(context: Context) {
  if (!recent(context.identity.authenticatedAt)) throw new OrganizerFinancialMfaError("PRIMARY_REAUTH_REQUIRED", 403);
}
function configured() {
  const key = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!key || Buffer.byteLength(key) < 32 || key === process.env.JWT_SECRET) throw new OrganizerFinancialMfaError("MFA_UNAVAILABLE", 503);
}
async function contextFor(request: NextRequest, knownScope?: OrganizerScope): Promise<Context> {
  const scope = knownScope ?? await getOrganizerScope(request);
  const identity = scope && await readSession(request.cookies, "organizer");
  if (!scope || !identity || String(identity.subjectId) !== String(scope.userId) || String(identity.organizationId) !== String(scope.organizationId)) {
    throw new OrganizerFinancialMfaError("UNAUTHORIZED", 401);
  }
  return { scope, identity };
}
async function initialize() {
  await dbConnect();
  // Collections/indexes must exist before entering a MongoDB transaction.
  await Promise.all([OrganizerMfaDB.init(), OrganizerMfaChallengeDB.init()]);
}
async function rate(context: Context, action: "setup" | "verify") {
  if (!await allowFinancialAction("organizer-mfa-" + action, String(context.scope.userId), action === "setup" ? 3 : 5)) {
    throw new OrganizerFinancialMfaError("MFA_RATE_LIMITED", 429);
  }
}
async function lockContext(context: Context, session: ClientSession) {
  const { scope, identity } = context;
  const user = await UserDB.findOneAndUpdate({ _id: scope.userId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } },
    { $inc: { privacyGuard: 1 } }, { session, new: true }).select("login").lean<{ login: string }>();
  const activeSession = await SessionDB.exists({ _id: identity._id, role: "organizer", subjectId: scope.userId, organizationId: scope.organizationId, expiresAt: { $gt: new Date() } }).session(session);
  const member = await OrganizationMemberDB.exists({ userId: scope.userId, organizationId: scope.organizationId, active: true }).session(session);
  const organization = await OrganizationDB.exists({ _id: scope.organizationId, active: true }).session(session);
  if (!user || !activeSession || !member || !organization) throw new OrganizerFinancialMfaError("UNAUTHORIZED", 401);
  return user;
}
async function factorFor(subjectId: Types.ObjectId, session?: ClientSession) {
  return OrganizerMfaDB.findOne({ subjectId }).select("subjectId version state +recoverySessionId +secretEncrypted +recoveryHashes lastAcceptedStep +verificationFailures +verificationBlockedUntil +verificationFailureExpiresAt")
    .session(session ?? null).lean<Factor>();
}
function enrollmentPayload(enrollment: ReturnType<typeof newTotpEnrollment>, expiresAt: Date) {
  return { enrolled: false, recentlyVerified: false, enrollment: { secret: enrollment.secret, otpauthUri: enrollment.otpauthUri, recoveryCodes: enrollment.recoveryCodes, expiresAt: expiresAt.toISOString() } };
}
async function saveChallenge(context: Context, factorVersion: string, login: string, session: ClientSession, sessionId = context.identity._id) {
  const enrollment = newTotpEnrollment(String(context.scope.userId), login, "organizer-financial");
  const expiresAt = new Date(Date.now() + ENROLLMENT_SECONDS * 1000);
  await OrganizerMfaChallengeDB.findOneAndUpdate({ subjectId: context.scope.userId }, { $set: {
    sessionId, organizationId: context.scope.organizationId, factorVersion,
    secretEncrypted: encryptAdminSecret(enrollment.secret), recoveryHashes: enrollment.recoveryHashes,
    attempts: 0, usedAt: null, expiresAt,
  } }, { upsert: true, session, runValidators: true });
  return NextResponse.json(enrollmentPayload(enrollment, expiresAt), { headers: PRIVATE_HEADERS });
}
async function revokeProofs(subjectId: Types.ObjectId, session: ClientSession) {
  await SessionDB.updateMany({ role: "organizer", subjectId }, { $unset: { financialMfaVersion: 1, financialMfaVerifiedAt: 1 } }, { session });
}
async function rotate(context: Context, response: NextResponse, session: ClientSession, factorVersion?: string, verifiedAt?: Date) {
  const removed = await SessionDB.deleteOne({ _id: context.identity._id, role: "organizer", subjectId: context.scope.userId, expiresAt: { $gt: new Date() } }, { session });
  if (removed.deletedCount !== 1) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
  return issueSession(response, "organizer", context.scope.userId, context.scope.organizationId, {
    session, authenticatedAt: context.identity.authenticatedAt ?? new Date(0), expiresAt: context.identity.expiresAt,
    financialMfaVersion: factorVersion, financialMfaVerifiedAt: verifiedAt,
  });
}
function proofFor(context: Context, factor: Pick<Factor, "state" | "version"> | null): OrganizerFinancialMfaProof | null {
  const verifiedAt = context.identity.financialMfaVerifiedAt;
  if (!factor || factor.state !== "active" || factor.version !== context.identity.financialMfaVersion || !recent(verifiedAt)) return null;
  return { sessionId: String(context.identity._id), subjectId: String(context.scope.userId), organizationId: String(context.scope.organizationId), factorVersion: factor.version, verifiedAt: verifiedAt!, verifiedUntil: new Date(verifiedAt!.getTime() + FINANCIAL_MFA_SECONDS * 1000) };
}

export async function organizerFinancialMfaStatus(request: NextRequest) {
  const context = await contextFor(request);
  const factor = await factorFor(context.scope.userId);
  const proof = proofFor(context, factor);
  const recoveringHere = factor?.state === "recovering" && String(factor.recoverySessionId) === String(context.identity._id);
  return NextResponse.json({ enrolled: Boolean(factor && !recoveringHere), recentlyVerified: Boolean(proof), verifiedUntil: proof?.verifiedUntil.toISOString() ?? null,
    primaryFresh: recent(context.identity.authenticatedAt), primaryReauthenticateUrl: "/entrar", expiresInSeconds: FINANCIAL_MFA_SECONDS }, { headers: PRIVATE_HEADERS });
}

export async function beginOrganizerFinancialMfa(request: NextRequest) {
  const context = await contextFor(request);
  primaryRequired(context); configured(); await initialize(); await rate(context, "setup");
  return withDbTransaction(async session => {
    const user = await lockContext(context, session), factor = await factorFor(context.scope.userId, session);
    if (factor && (factor.state !== "recovering" || String(factor.recoverySessionId) !== String(context.identity._id))) throw new OrganizerFinancialMfaError("MFA_ALREADY_ENROLLED", 409);
    return saveChallenge(context, factor?.version ?? "", user.login, session);
  });
}

export async function completeOrganizerFinancialMfa(request: NextRequest, code: string, recoverySaved: boolean) {
  const context = await contextFor(request);
  configured(); await initialize(); await rate(context, "verify");
  const challenge = await OrganizerMfaChallengeDB.findOneAndUpdate({
    subjectId: context.scope.userId, sessionId: context.identity._id, organizationId: context.scope.organizationId,
    usedAt: null, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 },
  }, { $inc: { attempts: 1 } }, { new: true }).select("_id factorVersion +secretEncrypted +recoveryHashes").lean<Challenge>();
  const factor = await factorFor(context.scope.userId);
  const retryAfter = !challenge && factor?.state === "active" ? organizerMfaRetryAfter(factor) : 0;
  if (retryAfter) throw new OrganizerFinancialMfaError("MFA_RATE_LIMITED", 429, retryAfter);
  if (challenge) primaryRequired(context);
  if (challenge ? (!recoverySaved || (factor?.version ?? "") !== challenge.factorVersion) : (!factor || factor.state !== "active")) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
  const secret = decryptAdminSecret(challenge ? challenge.secretEncrypted : factor?.secretEncrypted);
  const step = secret ? verifiedTotpStep(secret, code) : null;
  if (step === null) {
    if (!challenge && factor?.state === "active") await recordOrganizerMfaFailure(context.scope.userId, factor.version);
    throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
  }
  try {
    return await withDbTransaction(async session => {
      await lockContext(context, session);
      let version = factor?.version ?? "";
      const now = new Date();
      if (challenge) {
        primaryRequired(context);
        const consumed = await OrganizerMfaChallengeDB.updateOne({ _id: challenge._id, sessionId: context.identity._id, usedAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } }, { session });
        if (consumed.modifiedCount !== 1 || challenge.recoveryHashes.length !== 10) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
        version = randomBytes(32).toString("hex");
        const values = { secretEncrypted: challenge.secretEncrypted, recoveryHashes: challenge.recoveryHashes, version, state: "active", lastAcceptedStep: step, enrolledAt: now, lastVerifiedAt: now, verificationFailures: 0 };
        if (challenge.factorVersion) {
          const accepted = await OrganizerMfaDB.updateOne({ subjectId: context.scope.userId, version: challenge.factorVersion, state: "recovering", recoverySessionId: context.identity._id }, { $set: values, $unset: { recoverySessionId: 1, verificationBlockedUntil: 1, verificationFailureExpiresAt: 1 } }, { session });
          if (accepted.modifiedCount !== 1) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
        } else await new OrganizerMfaDB({ subjectId: context.scope.userId, ...values }).save({ session });
        await revokeProofs(context.scope.userId, session);
      } else {
        const accepted = await OrganizerMfaDB.updateOne({ subjectId: context.scope.userId, version, state: "active", lastAcceptedStep: { $lt: step }, $or: [{ verificationFailureExpiresAt: { $lte: now } }, { verificationBlockedUntil: null }, { verificationBlockedUntil: { $lte: now } }] },
          { $set: { lastAcceptedStep: step, lastVerifiedAt: now, verificationFailures: 0 }, $unset: { verificationBlockedUntil: 1, verificationFailureExpiresAt: 1 } }, { session });
        if (accepted.modifiedCount !== 1) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
      }
      const response = NextResponse.json({ verified: true, recentlyVerified: true, verifiedUntil: new Date(now.getTime() + FINANCIAL_MFA_SECONDS * 1000).toISOString() }, { headers: PRIVATE_HEADERS });
      await rotate(context, response, session, version, now);
      await OrganizerMfaChallengeDB.deleteMany({ subjectId: context.scope.userId }, { session });
      await recordAudit({ actorId: context.scope.userId, role: "organizer", organizationId: context.scope.organizationId, resourceId: context.scope.userId, action: challenge ? "organizer.mfa.enroll" : "organizer.mfa.verify" }, session);
      return response;
    });
  } catch (error) {
    if (!challenge && factor?.state === "active" && error instanceof OrganizerFinancialMfaError && error.code === "MFA_INVALID") await recordOrganizerMfaFailure(context.scope.userId, factor.version);
    if (error && typeof error === "object" && "code" in error && error.code === 11000) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
    throw error;
  }
}

export async function recoverOrganizerFinancialMfa(request: NextRequest, code: string) {
  const context = await contextFor(request);
  primaryRequired(context); configured(); await initialize(); await rate(context, "verify");
  const hash = recoveryCodeHash(String(context.scope.userId), code, "organizer-financial");
  if (!hash) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
  return withDbTransaction(async session => {
    const user = await lockContext(context, session);
    primaryRequired(context);
    const version = randomBytes(32).toString("hex");
    const accepted = await OrganizerMfaDB.updateOne({ subjectId: context.scope.userId, recoveryHashes: hash }, { $pull: { recoveryHashes: hash }, $set: { version, state: "recovering", recoverySessionId: context.identity._id } }, { session });
    if (accepted.modifiedCount !== 1) throw new OrganizerFinancialMfaError("MFA_INVALID", 400);
    await revokeProofs(context.scope.userId, session);
    const response = NextResponse.json({}, { headers: PRIVATE_HEADERS });
    const nextSessionId = await rotate(context, response, session);
    await OrganizerMfaDB.updateOne({ subjectId: context.scope.userId, version }, { $set: { recoverySessionId: nextSessionId } }, { session });
    const setup = await saveChallenge(context, version, user.login, session, nextSessionId);
    for (const cookie of response.cookies.getAll()) setup.cookies.set(cookie);
    await recordAudit({ actorId: context.scope.userId, role: "organizer", organizationId: context.scope.organizationId, resourceId: context.scope.userId, action: "organizer.mfa.recovery" }, session);
    return setup;
  });
}

/** The proof belongs to this cookie's subject and organization, never to an input account ID. */
export async function requireOrganizerFinancialMfa(request: NextRequest, scope: OrganizerScope): Promise<OrganizerFinancialMfaProof | NextResponse> {
  try {
    configured();
    const context = await contextFor(request, scope), factor = await factorFor(scope.userId);
    const proof = proofFor(context, factor);
    if (proof) return proof;
    throw new OrganizerFinancialMfaError(factor ? "MFA_REQUIRED" : "MFA_ENROLLMENT_REQUIRED", 403);
  } catch (error) { return organizerFinancialMfaError(error); }
}
