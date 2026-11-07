import {
  clearGuestSessionCookie,
  getGuestSessionPhone,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const phone = getGuestSessionPhone(request);
  if (!phone) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
  try {
    await dbConnect();
    const account = await GuestAccountDB.findOne({ phone }).select(
      "name phone email googleSub",
    );
    if (!account) {
      return NextResponse.json({ message: "Conta de convidado não encontrada" }, { status: 404 });
    }
    return NextResponse.json({
      name: account.name,
      phone: account.phone,
      email: account.email ?? null,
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
