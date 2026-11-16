import {
  accountNeedsMigration,
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { verifyOtp } from "@/lib/guest-otp";
import { backfillGuestAccountRecords } from "@/lib/guest-account";
import dbConnect from "@/lib/mongodb";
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
    await dbConnect();
    const account = identity.accountId
      ? await GuestAccountDB.findById(identity.accountId).select("+googleSub")
      : await GuestAccountDB.findOne({ phone: identity.phone }).select(
          "+googleSub",
        );
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    if (!account.email) {
      return NextResponse.json(
        { message: "Adicione um e-mail antes de confirmá-lo" },
        { status: 409 },
      );
    }

    const verification = await verifyOtp(account.email, "verification", result.data.code);
    if (!verification.ok) {
      return NextResponse.json({ message: verification.message }, { status: 401 });
    }

    account.emailVerified = true;
    if (!account.migratedAt) account.migratedAt = new Date();
    await account.save();
    await backfillGuestAccountRecords(String(account._id), account.phone);

    return NextResponse.json({
      account: {
        name: account.name ?? "",
        phone: account.phone ?? null,
        email: account.email ?? null,
        emailVerified: true,
        emailNotificationsEnabled: account.emailNotificationsEnabled !== false,
        googleLinked: Boolean(account.googleSub),
        migrationRequired: accountNeedsMigration(account),
      },
    });
  } catch (error) {
    console.error("Erro ao verificar e-mail do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível confirmar seu e-mail" },
      { status: 500 },
    );
  }
}
