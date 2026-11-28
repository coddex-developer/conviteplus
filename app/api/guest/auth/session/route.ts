import {
  clearGuestSessionCookie,
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { getGuestAccount } from "@/lib/guest-account";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
  try {
    const account = await getGuestAccount(identity.accountId);
    if (!account) {
      return NextResponse.json({ message: "Conta de convidado não encontrada" }, { status: 404 });
    }
    return NextResponse.json({
      name: account.name,
      phone: account.phone ?? null,
      email: account.emailVerified ? account.email ?? null : null,
      googlePicture: account.googlePicture ?? null,
      googleLinked: Boolean(account.googleSub),
    });
  } catch (error) {
    console.error("Erro ao buscar conta do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar sua conta" },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  clearGuestSessionCookie(response);
  return response;
}
