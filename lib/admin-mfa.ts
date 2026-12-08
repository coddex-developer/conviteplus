import { createHash, randomBytes } from "node:crypto";
import mongoose, { type ClientSession, type Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { adminCredentialVersion } from "@/lib/admin-credentials";
import { encryptAdminSecret, decryptAdminSecret } from "@/lib/admin-settings";
import { newTotpEnrollment, recoveryCodeHash, verifiedTotpStep } from "@/lib/admin-totp";
import { recordAudit } from "@/lib/audit";
import dbConnect from "@/lib/mongodb";
import { endSession, issueSession, revokeSubjectSessions } from "@/lib/session";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import AdminMfaDB from "@/models/AdminMfaDB";
import AdminMfaChallengeDB from "@/models/AdminMfaChallengeDB";
import UserDB from "@/models/UserDB";

const CHALLENGE_COOKIE = "conviteplus_admin_mfa_challenge";
const CHALLENGE_SECONDS = 5 * 60;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export class AdminMfaChallengeError extends Error {}

type Challenge = {
  _id: Types.ObjectId;
  subjectId: Types.ObjectId;
  credentialVersion: string;
  factorVersion: string;
  purpose: "enroll" | "login";
  secretEncrypted?: string;
  recoveryHashes?: string[];
};
type Factor = { version: string; secretEncrypted: string; recoveryHashes: string[]; lastAcceptedStep: number };

function challengeHash(token: string | undefined) {
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
function setChallengeCookie(response: NextResponse, token: string) {
  response.cookies.set(CHALLENGE_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/auth",
    maxAge: token ? CHALLENGE_SECONDS : 0,
  });
}
export function clearAdminMfaChallenge(response: NextResponse) { setChallengeCookie(response, ""); }

async function createChallenge(subjectId: string, factorVersion: string, purpose: "enroll" | "login", session?: ClientSession) {
  const token = randomBytes(32).toString("base64url");
  const enrollment = purpose === "enroll" ? newTotpEnrollment(subjectId, process.env.ADMIN_USERNAME!) : null;
  await new AdminMfaChallengeDB({
    tokenHash: challengeHash(token), subjectId, purpose, factorVersion,
    credentialVersion: adminCredentialVersion(),
    secretEncrypted: enrollment ? encryptAdminSecret(enrollment.secret) : undefined,
    recoveryHashes: enrollment?.recoveryHashes,
    expiresAt: new Date(Date.now() + CHALLENGE_SECONDS * 1000),
  }).save({ session });
  const response = NextResponse.json({
    authenticated: false, mfaRequired: true,
    ...(enrollment ? { enrollment: { secret: enrollment.secret, otpauthUri: enrollment.otpauthUri, recoveryCodes: enrollment.recoveryCodes } } : {}),
  }, { headers: PRIVATE_HEADERS });
  setChallengeCookie(response, token);
  return response;
}

export async function beginAdminMfa(subjectId: string) {
  adminCredentialVersion();
  await dbConnect();
  await Promise.all([AdminMfaDB.init(), AdminMfaChallengeDB.init()]);
  const factor = await AdminMfaDB.findOne({ subjectId }).select("version").lean<{ version: string }>();
  return createChallenge(subjectId, factor?.version ?? "", factor ? "login" : "enroll");
}

/** A challenge is bound to the password version and browser; the factor claim and session commit together. */
export async function completeAdminMfa(request: NextRequest, code: string, recoverySaved: boolean) {
  const hash = challengeHash(request.cookies.get(CHALLENGE_COOKIE)?.value);
  if (!hash) throw new AdminMfaChallengeError();
  await dbConnect();
  const version = adminCredentialVersion();
  const challenge = await AdminMfaChallengeDB.findOneAndUpdate({
    tokenHash: hash, credentialVersion: version, usedAt: null, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 },
  }, { $inc: { attempts: 1 } }, { new: true })
    .select("subjectId credentialVersion factorVersion purpose +secretEncrypted +recoveryHashes").lean<Challenge>();
  if (!challenge) throw new AdminMfaChallengeError();
  const subjectId = String(challenge.subjectId);
  if (!await allowFinancialAction("admin-mfa-verify", subjectId, 5)) throw new AdminMfaChallengeError();
  const factor = await AdminMfaDB.findOne({ subjectId }).select("+secretEncrypted +recoveryHashes version lastAcceptedStep").lean<Factor>();
  if ((factor?.version ?? "") !== challenge.factorVersion) throw new AdminMfaChallengeError();
  const secret = decryptAdminSecret(challenge.purpose === "enroll" ? challenge.secretEncrypted : factor?.secretEncrypted);
  if (!secret || (challenge.purpose === "enroll" && !recoverySaved)) throw new AdminMfaChallengeError();
  const step = verifiedTotpStep(secret, code);
  const recoveryHash = challenge.purpose === "login" ? recoveryCodeHash(subjectId, code) : null;
  if (step === null && (!recoveryHash || !factor?.recoveryHashes.includes(recoveryHash))) throw new AdminMfaChallengeError();

  const session = await mongoose.startSession();
  try {
    const response = await session.withTransaction(async () => {
      const active = await UserDB.exists({ _id: subjectId, role: "admin", login: process.env.ADMIN_USERNAME, active: true }).session(session);
      if (!active || adminCredentialVersion() !== version) throw new AdminMfaChallengeError();
      const consumed = await AdminMfaChallengeDB.updateOne({
        _id: challenge._id, usedAt: null, credentialVersion: version, expiresAt: { $gt: new Date() },
      }, { $set: { usedAt: new Date() } }, { session });
      if (consumed.modifiedCount !== 1) throw new AdminMfaChallengeError();
      let factorVersion = challenge.factorVersion;
      if (challenge.purpose === "enroll") {
        if (step === null || !challenge.secretEncrypted || challenge.recoveryHashes?.length !== 10) throw new AdminMfaChallengeError();
        factorVersion = randomBytes(32).toString("hex");
        const values = {
          secretEncrypted: challenge.secretEncrypted, recoveryHashes: challenge.recoveryHashes,
          version: factorVersion, lastAcceptedStep: step, enrolledAt: new Date(), lastVerifiedAt: new Date(),
        };
        if (challenge.factorVersion) {
          const replaced = await AdminMfaDB.updateOne({ subjectId, version: challenge.factorVersion }, { $set: values }, { session });
          if (replaced.modifiedCount !== 1) throw new AdminMfaChallengeError();
        } else {
          await new AdminMfaDB({ subjectId, ...values }).save({ session });
        }
        await revokeSubjectSessions("admin", subjectId, session);
        await recordAudit({ actorId: subjectId, role: "admin", resourceId: subjectId, action: "admin.mfa.enroll" }, session);
      } else if (step !== null) {
        const accepted = await AdminMfaDB.updateOne({ subjectId, version: factorVersion, lastAcceptedStep: { $lt: step } },
          { $set: { lastAcceptedStep: step, lastVerifiedAt: new Date() } }, { session });
        if (accepted.modifiedCount !== 1) throw new AdminMfaChallengeError();
      } else {
        // A recovery code rotates the authenticator; it never disables MFA or grants a password-only session.
        factorVersion = randomBytes(32).toString("hex");
        const accepted = await AdminMfaDB.updateOne({ subjectId, version: challenge.factorVersion, recoveryHashes: recoveryHash },
          { $pull: { recoveryHashes: recoveryHash }, $set: { version: factorVersion } }, { session });
        if (accepted.modifiedCount !== 1) throw new AdminMfaChallengeError();
        await revokeSubjectSessions("admin", subjectId, session);
        await recordAudit({ actorId: subjectId, role: "admin", resourceId: subjectId, action: "admin.mfa.recovery" }, session);
        return createChallenge(subjectId, factorVersion, "enroll", session);
      }
      const result = NextResponse.json({ authenticated: true }, { headers: PRIVATE_HEADERS });
      await recordAudit({ actorId: subjectId, role: "admin", resourceId: subjectId, action: "session.login" }, session);
      await endSession(request, result, "admin", session);
      await issueSession(result, "admin", subjectId, undefined, { session, credentialVersion: version, mfaVersion: factorVersion, authenticatedAt: new Date() });
      clearAdminMfaChallenge(result);
      return result;
    });
    if (!response) throw new AdminMfaChallengeError();
    return response;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) throw new AdminMfaChallengeError();
    throw error;
  } finally { await session.endSession(); }
}
