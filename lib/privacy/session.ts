import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";

export async function hasRecentPrivacySession(request: NextRequest, role: "guest" | "organizer", subjectId: string) {
  const session = await readSession(request.cookies, role);
  if (!session || String(session.subjectId) !== subjectId) return false;
  const authenticatedAt = session.authenticatedAt ?? session.createdAt;
  if (!authenticatedAt) return false;
  const age = Date.now() - authenticatedAt.getTime();
  return Number.isFinite(age) && age >= 0 && age <= 15 * 60_000;
}

export function privacyReauthenticationResponse() {
  return NextResponse.json({ code: "REAUTHENTICATION_REQUIRED", message: "Para proteger seus dados, saia e entre novamente antes de exportar ou excluir a conta." },
    { status: 401, headers: { "Cache-Control": "private, no-store" } });
}
