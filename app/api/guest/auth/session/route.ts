import {
  clearGuestSessionCookie,
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
  try {
    await dbConnect();
    const account = identity.accountId
      ? await GuestAccountDB.findById(identity.accountId).select("name phone email googlePicture +googleSub")
      : await GuestAccountDB.findOne({ phone: identity.phone }).select("name phone email googlePicture +googleSub");
    if (!account) {
      return NextResponse.json({ message: "Conta de convidado não encontrada" }, { status: 404 });
    }
    return NextResponse.json({
      name: account.name,
      phone: account.phone ?? null,
      email: account.email ?? null,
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
