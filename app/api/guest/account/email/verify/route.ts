import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { verifyOtp } from "@/lib/guest-otp";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

export async function POST(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = z
    .object({ code: z.string().trim().regex(/^\d{6}$/) })
    .strict()
    .safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe o código de seis dígitos" },
      { status: 400 },
    );
  }

  try {
    const account = await getGuestAccount(identity.accountId);
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    const address = account.pendingEmail ?? (!account.emailVerified ? account.email : null);
    if (!address) {
      return NextResponse.json(
        { message: "Adicione um e-mail antes de confirmá-lo" },
        { status: 409 },
      );
    }

    const verification = await verifyOtp(address, "verification", result.data.code);
    if (!verification.ok) {
      return NextResponse.json({ message: verification.message }, { status: 401 });
    }

    const updated = await GuestAccountDB.findOneAndUpdate(
      {
        _id: account._id,
        ...(account.pendingEmail
          ? { pendingEmail: address }
          : { email: address, emailVerified: { $ne: true }, pendingEmail: null }),
      },
      {
        $set: { email: address, emailVerified: true },
        $unset: { pendingEmail: "", emailVerificationTokenHash: "", emailVerificationExpiresAt: "" },
      },
      { new: true, runValidators: true },
    ).select("+googleSub");
    if (!updated) {
      return NextResponse.json({ message: "O e-mail pendente mudou. Solicite um novo código." }, { status: 409 });
    }

    return NextResponse.json({ account: guestAccountForClient(updated) });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail já está associado a outra conta." }, { status: 409 });
    }
    console.error("Erro ao verificar e-mail do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível confirmar seu e-mail" },
      { status: 500 },
    );
  }
}
