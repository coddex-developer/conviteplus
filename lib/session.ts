import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { ClientSession, Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import SessionDB from "@/models/SessionDB";
import { ADMIN_SESSION_SECONDS } from "@/lib/admin-session-policy";

type SessionRole = "admin" | "organizer" | "guest" | "organizer_support" | "guest_support";
const SESSION_SECONDS = { admin: ADMIN_SESSION_SECONDS, organizer: 8 * 60 * 60, guest: 8 * 60 * 60, organizer_support: 60 * 60, guest_support: 60 * 60 } as const;

function tokenHash(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}

function cookieName(role: SessionRole) {
  return `conviteplus_${role}_session`;
}

function setSessionCookie(response: NextResponse, role: SessionRole, token: string, expiresAt?: Date) {
  response.cookies.set(cookieName(role), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: role === "admin" ? "strict" : "lax",
    path: "/",
    maxAge: token ? (expiresAt ? Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)) : SESSION_SECONDS[role]) : 0,
  });
}

export async function issueSession(
  response: NextResponse,
  role: SessionRole,
  subjectId: string | Types.ObjectId,
  organizationId?: string | Types.ObjectId,
  security?: { session?: ClientSession; credentialVersion?: string; mfaVersion?: string; financialMfaVersion?: string; financialMfaVerifiedAt?: Date; authenticatedAt: Date; expiresAt?: Date },
) {
  await dbConnect();
  const token = randomBytes(32).toString("base64url");
  const authenticatedAt = security?.authenticatedAt ?? new Date();
  const expiresAt = security?.expiresAt ?? new Date((role === "admin" ? authenticatedAt.getTime() : Date.now()) + SESSION_SECONDS[role] * 1000);
  const row = {
    tokenHash: tokenHash(token),
    role,
    subjectId,
    organizationId,
    expiresAt,
    authenticatedAt,
    ...(role === "admin" && security ? { credentialVersion: security.credentialVersion, mfaVersion: security.mfaVersion } : {}),
    ...(role === "organizer" && security ? { financialMfaVersion: security.financialMfaVersion, financialMfaVerifiedAt: security.financialMfaVerifiedAt } : {}),
  };
  const created = security?.session ? await new SessionDB(row).save({ session: security.session }) : await SessionDB.create(row);
  setSessionCookie(response, role, token, role === "admin" ? expiresAt : security?.expiresAt);
  return created._id;
}

export async function readSession(
  cookies: { get(name: string): { value: string } | undefined },
  role: SessionRole,
) {
  const hash = tokenHash(cookies.get(cookieName(role))?.value);
  if (!hash) return null;
  await dbConnect();
  return SessionDB.findOne({ tokenHash: hash, role, expiresAt: { $gt: new Date() } })
    .select("_id subjectId organizationId +credentialVersion +mfaVersion +financialMfaVersion financialMfaVerifiedAt authenticatedAt createdAt expiresAt")
    .lean<{ _id: Types.ObjectId; subjectId: Types.ObjectId; organizationId?: Types.ObjectId; credentialVersion?: string; mfaVersion?: string; financialMfaVersion?: string; financialMfaVerifiedAt?: Date; authenticatedAt?: Date; createdAt?: Date; expiresAt: Date }>();
}

export function clearSessionCookie(response: NextResponse, role: SessionRole) {
  setSessionCookie(response, role, "");
}

export async function endSession(request: NextRequest, response: NextResponse, role: SessionRole, session?: ClientSession) {
  const hash = tokenHash(request.cookies.get(cookieName(role))?.value);
  if (hash) {
    await dbConnect();
    if (session) await SessionDB.deleteOne({ tokenHash: hash, role }, { session });
    else await SessionDB.deleteOne({ tokenHash: hash, role });
  }
  clearSessionCookie(response, role);
}

export async function revokeSubjectSessions(
  role: SessionRole,
  subjectId: string | Types.ObjectId,
  session?: ClientSession,
) {
  await dbConnect();
  return SessionDB.deleteMany({ role: role === "guest" || role === "organizer" ? { $in: [role, `${role}_support`] } : role, subjectId }, { session });
}
