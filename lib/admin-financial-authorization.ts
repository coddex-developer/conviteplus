import { createHash, randomBytes } from "node:crypto";
import type { ClientSession } from "mongoose";
import type { NextRequest } from "next/server";
import { authenticateAdmin, getAdminSession } from "@/lib/admin-auth";
import { adminCredentialVersion } from "@/lib/admin-credentials";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { verifiedTotpStep } from "@/lib/admin-totp";
import { readSession } from "@/lib/session";
import { withDbTransaction } from "@/lib/db-transaction";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import AdminMfaDB from "@/models/AdminMfaDB";
import SessionDB from "@/models/SessionDB";
import AdminFinancialAuthorizationDB from "@/models/AdminFinancialAuthorizationDB";
import UserDB from "@/models/UserDB";
import { ADMIN_FINANCIAL_PROOF_MS, financialOperationHash, type FinancialOperation } from "@/lib/admin-financial-operation";

export class FinancialAuthorizationError extends Error {}
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

async function identity(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) throw new FinancialAuthorizationError("Sessão administrativa inválida.");
  const row = await readSession(request.cookies, "admin");
  if (!row || String(row.subjectId) !== actor.id || !row.mfaVersion || row.credentialVersion !== adminCredentialVersion()) {
    throw new FinancialAuthorizationError("Sessão administrativa inválida.");
  }
  return { actorId: actor.id, sessionId: row._id, credentialVersion: row.credentialVersion, mfaVersion: row.mfaVersion, sessionExpiresAt: row.expiresAt };
}

async function assertCurrent(actor: Awaited<ReturnType<typeof identity>>, session: ClientSession) {
  if (actor.credentialVersion !== adminCredentialVersion()) throw new FinancialAuthorizationError("Credenciais alteradas.");
  const now = new Date();
  const live = await SessionDB.exists({ _id: actor.sessionId, role: "admin", subjectId: actor.actorId,
    credentialVersion: actor.credentialVersion, mfaVersion: actor.mfaVersion, expiresAt: { $gt: now } }).session(session);
  const user = await UserDB.exists({ _id: actor.actorId, role: "admin", login: process.env.ADMIN_USERNAME, active: true }).session(session);
  const factor = await AdminMfaDB.exists({ subjectId: actor.actorId, version: actor.mfaVersion }).session(session);
  if (!live || !user || !factor) throw new FinancialAuthorizationError("Autorização administrativa inválida.");
}

/** Issue only after password and a new TOTP; operation must have been validated against domain data by the caller. */
export async function authorizeFinancialOperation(request: NextRequest, operation: FinancialOperation, password: string, code: string) {
  const actor = await identity(request);
  if (!await allowFinancialAction("admin-financial-reauth", actor.actorId, 5)) throw new FinancialAuthorizationError("Muitas tentativas. Tente novamente.");
  const credentials = await authenticateAdmin(process.env.ADMIN_USERNAME ?? "", password);
  if (!credentials || credentials.id !== actor.actorId) throw new FinancialAuthorizationError("Senha ou código inválido.");
  const factor = await AdminMfaDB.findOne({ subjectId: actor.actorId, version: actor.mfaVersion }).select("+secretEncrypted lastAcceptedStep").lean<{ secretEncrypted: string; lastAcceptedStep: number }>();
  const secret = factor && decryptAdminSecret(factor.secretEncrypted);
  const step = secret ? verifiedTotpStep(secret, code) : null;
  if (step === null || !factor || step <= factor.lastAcceptedStep) throw new FinancialAuthorizationError("Senha ou código inválido ou já utilizado.");
  const operationHash = financialOperationHash(operation);
  const token = randomBytes(32).toString("base64url");
  await AdminFinancialAuthorizationDB.init();
  await withDbTransaction(async session => {
    await assertCurrent(actor, session);
    const claimed = await AdminMfaDB.updateOne({ subjectId: actor.actorId, version: actor.mfaVersion, lastAcceptedStep: { $lt: step } },
      { $set: { lastAcceptedStep: step, lastVerifiedAt: new Date() } }, { session });
    if (claimed.modifiedCount !== 1) throw new FinancialAuthorizationError("Código já utilizado.");
    await new AdminFinancialAuthorizationDB({ tokenHash: digest(token), subjectId: actor.actorId, sessionId: actor.sessionId,
      credentialVersion: actor.credentialVersion, mfaVersion: actor.mfaVersion, operationHash,
      expiresAt: new Date(Math.min(Date.now() + ADMIN_FINANCIAL_PROOF_MS, actor.sessionExpiresAt.getTime())) }).save({ session });
  });
  return token;
}

/** Caller MUST use the same transaction to reserve the financial operation before contacting the payment provider. */
export async function consumeFinancialAuthorization(request: NextRequest, operation: FinancialOperation, token: string, session: ClientSession) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new FinancialAuthorizationError("Confirmação financeira inválida.");
  const actor = await identity(request);
  await assertCurrent(actor, session);
  const claimed = await AdminFinancialAuthorizationDB.updateOne({
    tokenHash: digest(token), subjectId: actor.actorId, sessionId: actor.sessionId,
    credentialVersion: actor.credentialVersion, mfaVersion: actor.mfaVersion, operationHash: financialOperationHash(operation),
    consumedAt: null, expiresAt: { $gt: new Date() },
  }, { $set: { consumedAt: new Date() } }, { session });
  if (claimed.modifiedCount !== 1) throw new FinancialAuthorizationError("Confirmação expirada, inválida ou já utilizada.");
  return actor.actorId;
}
