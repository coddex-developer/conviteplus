import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { ClientSession, Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import SessionDB from "@/models/SessionDB";

type SessionRole = "admin" | "organizer" | "guest";
const SESSION_SECONDS = { admin: 2 * 60 * 60, organizer: 8 * 60 * 60, guest: 8 * 60 * 60 } as const;

function tokenHash(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}

function cookieName(role: SessionRole) {
  return `conviteplus_${role}_session`;
}

function setSessionCookie(response: NextResponse, role: SessionRole, token: string) {
  response.cookies.set(cookieName(role), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: role === "admin" ? "strict" : "lax",
    path: "/",
    maxAge: token ? SESSION_SECONDS[role] : 0,
  });
}

export async function issueSession(
  response: NextResponse,
  role: SessionRole,
  subjectId: string | Types.ObjectId,
  organizationId?: string | Types.ObjectId,
) {
  await dbConnect();
  const token = randomBytes(32).toString("base64url");
  await SessionDB.create({
    tokenHash: tokenHash(token),
    role,
    subjectId,
    organizationId,
    expiresAt: new Date(Date.now() + SESSION_SECONDS[role] * 1000),
  });
  setSessionCookie(response, role, token);
}

export async function readSession(
  cookies: { get(name: string): { value: string } | undefined },
  role: SessionRole,
) {
  const hash = tokenHash(cookies.get(cookieName(role))?.value);
  if (!hash) return null;
  await dbConnect();
  return SessionDB.findOne({ tokenHash: hash, role, expiresAt: { $gt: new Date() } })
    .select("_id subjectId organizationId")
    .lean<{ _id: Types.ObjectId; subjectId: Types.ObjectId; organizationId?: Types.ObjectId }>();
}

export function clearSessionCookie(response: NextResponse, role: SessionRole) {
  setSessionCookie(response, role, "");
}

export async function endSession(request: NextRequest, response: NextResponse, role: SessionRole) {
  const hash = tokenHash(request.cookies.get(cookieName(role))?.value);
  if (hash) {
    await dbConnect();
    await SessionDB.deleteOne({ tokenHash: hash, role });
  }
  clearSessionCookie(response, role);
}

export async function revokeSubjectSessions(
  role: SessionRole,
  subjectId: string | Types.ObjectId,
  session?: ClientSession,
) {
  await dbConnect();
  return SessionDB.deleteMany({ role, subjectId }, { session });
}
