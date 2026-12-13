import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { connection, NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { readSession } from "@/lib/session";
import { ADMIN_SESSION_SECONDS } from "@/lib/admin-session-policy";
import UserDB from "@/models/UserDB";
import AdminMfaDB from "@/models/AdminMfaDB";
import {
  adminCredentialVersion,
  AdminAuthConfigurationError,
  ADMIN_USERNAME_MAX_LENGTH,
  ADMIN_PASSWORD_MAX_LENGTH,
} from "@/lib/admin-credentials";
export { AdminAuthConfigurationError } from "@/lib/admin-credentials";


function sameSecret(left: string, right: string, maxLength: number) {
  if (left.length > maxLength || right.length > maxLength) return false;
  // Compare transient credentials directly. The length prefix distinguishes NUL
  // padding, and UTF-16 preserves every code unit without UTF-8 replacement.
  const a = Buffer.alloc(4 + maxLength * 2);
  const b = Buffer.alloc(4 + maxLength * 2);
  try {
    a.writeUInt32LE(left.length, 0);
    b.writeUInt32LE(right.length, 0);
    a.write(left, 4, "utf16le");
    b.write(right, 4, "utf16le");
    return timingSafeEqual(a, b);
  } finally {
    a.fill(0);
    b.fill(0);
  }
}

export async function authenticateAdmin(username: string, password: string) {
  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUsername || !expectedPassword) {
    throw new AdminAuthConfigurationError("Credenciais de administração ausentes");
  }
  if (expectedUsername.length > ADMIN_USERNAME_MAX_LENGTH || expectedPassword.length > ADMIN_PASSWORD_MAX_LENGTH) {
    throw new AdminAuthConfigurationError("Credenciais de administração excedem os limites de login");
  }
  const usernameMatches = sameSecret(username, expectedUsername, ADMIN_USERNAME_MAX_LENGTH);
  const passwordMatches = sameSecret(password, expectedPassword, ADMIN_PASSWORD_MAX_LENGTH);
  if (!usernameMatches || !passwordMatches) {
    return null;
  }

  await dbConnect();
  await UserDB.init();
  const user = await UserDB.findOneAndUpdate(
    { role: "admin", login: expectedUsername },
    { $setOnInsert: { name: expectedUsername, active: true } },
    { upsert: true, new: true, runValidators: true },
  ).select("_id active");
  return user?.active === true ? { id: String(user._id) } : null;
}

async function activeAdminSession(cookieStore: { get(name: string): { value: string } | undefined }) {
  const session = await readSession(cookieStore, "admin");
  if (!session || !process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) return null;
  if (!session.mfaVersion || !session.authenticatedAt || session.credentialVersion !== adminCredentialVersion()) return null;
  if (!await AdminMfaDB.exists({ subjectId: session.subjectId, version: session.mfaVersion })) return null;
  const user = await UserDB.exists({
    _id: session.subjectId,
    role: "admin",
    login: process.env.ADMIN_USERNAME,
    active: true,
  });
  return user ? { id: String(user._id), authenticatedAt: session.authenticatedAt } : null;
}

export async function getAdminSession(request: NextRequest) {
  return activeAdminSession(request.cookies);
}

/** Sensitive changes require a recently completed password + MFA authentication. */
export async function getFreshAdminSession(request: NextRequest, maxAgeMs = ADMIN_SESSION_SECONDS * 1000) {
  const actor = await getAdminSession(request);
  if (!actor) return null;
  const age = Date.now() - actor.authenticatedAt.getTime();
  return Number.isFinite(age) && age >= 0 && age < maxAgeMs ? actor : null;
}

export const hasValidAdminSession = cache(async () => {
  await connection();
  return (await activeAdminSession(await cookies())) !== null;
});

export async function adminAuthorizationError(request: NextRequest) {
  try {
    if (await getAdminSession(request)) return null;
    return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  } catch {
    return NextResponse.json({ message: "Autenticação indisponível" }, { status: 503 });
  }
}
