import type { NextRequest, NextResponse } from "next/server";
import type { Types } from "mongoose";
import { issueSession, endSession, readSession, clearSessionCookie } from "@/lib/session";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";

export type SuspendedRole = "guest" | "organizer";
type CookieStore = { get(name: string): { value: string } | undefined };
export const suspendedPath = (role: SuspendedRole) => role === "guest" ? "/convidado/suspensa" : "/organizador/suspensa";
const supportRole = (role: SuspendedRole): "guest_support" | "organizer_support" => role === "guest" ? "guest_support" : "organizer_support";

export async function issueSuspendedSession(response: NextResponse, role: SuspendedRole, id: string | Types.ObjectId) {
  clearSessionCookie(response, role);
  return issueSession(response, supportRole(role), id);
}

export async function suspendedIdentity(cookies: CookieStore, role: SuspendedRole) {
  const session = await readSession(cookies, supportRole(role));
  if (!session) return null;
  const account = role === "guest"
    ? await GuestAccountDB.findOne({ _id: session.subjectId, active: false, emailVerified: true }).select("name").lean()
    : await UserDB.findOne({ _id: session.subjectId, role: "organizer", active: false, emailVerifiedAt: { $type: "date" } }).select("name").lean();
  return account ? { id: session.subjectId, name: account.name ?? "", role } : null;
}

export async function endSuspendedSession(request: NextRequest, response: NextResponse, role: SuspendedRole) {
  await endSession(request, response, supportRole(role));
}
