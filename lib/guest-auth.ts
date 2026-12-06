import { cookies } from "next/headers";
import { connection, NextRequest, NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import GuestAccountDB from "@/models/GuestAccountDB";

export function accountNeedsMigration(account: {
  email?: string | null;
  emailVerified?: boolean | null;
}) {
  return !account.email || account.emailVerified !== true;
}

async function guestIdentity(cookieStore: { get(name: string): { value: string } | undefined }) {
  const session = await readSession(cookieStore, "guest");
  if (!session) return null;
  // Revalidate the account even when a session token is still present.
  const activeAccount = await GuestAccountDB.exists({ _id: session.subjectId, active: { $ne: false } });
  if (!activeAccount) return null;
  return { accountId: String(session.subjectId), sessionId: String(session._id) };
}

export function getGuestSessionIdentity(request: NextRequest) {
  return guestIdentity(request.cookies);
}

export async function getGuestSessionFromCookies() {
  await connection();
  return guestIdentity(await cookies());
}

export async function hasValidGuestSession() {
  return (await getGuestSessionFromCookies()) !== null;
}

export function guestAuthorizationError() {
  return NextResponse.json(
    { message: "Entre na sua conta de convidado para continuar" },
    { status: 401 },
  );
}
