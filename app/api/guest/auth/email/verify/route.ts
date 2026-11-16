import {
  accountNeedsMigration,
  createGuestSessionToken,
  getGuestSessionIdentity,
  setGuestSessionCookie,
} from "@/lib/guest-auth";
import { normalizeOtpEmail, verifyOtp } from "@/lib/guest-otp";
import { backfillGuestAccountRecords } from "@/lib/guest-account";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { OTP_PURPOSES } from "@/models/GuestOtpDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const VerifyOtpSchema = z.object({
  email: z.string().trim().max(254),
  code: z.string().trim().regex(/^\d{6}$/),
  purpose: z.enum(OTP_PURPOSES).default("login"),
});

function accountForClient(account: {
  _id: unknown;
  name?: string;
  phone?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  googleSub?: string | null;
}) {
  return {
    name: account.name ?? "",
    phone: account.phone ?? null,
    email: account.email ?? null,
    emailVerified: account.emailVerified === true,
    googleLinked: Boolean(account.googleSub),
    migrationRequired: accountNeedsMigration(account),
  };
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = VerifyOtpSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe o e-mail e o código de seis dígitos" },
      { status: 400 },
    );
  }

  const normalized = normalizeOtpEmail(result.data.email);
  const verification = await verifyOtp(normalized, result.data.purpose, result.data.code);
  if (!verification.ok) {
    return NextResponse.json({ message: verification.message }, { status: 401 });
  }

  try {
    await dbConnect();

    let account = null;
    let created = false;
    const sessionIdentity = getGuestSessionIdentity(request);

    if (sessionIdentity?.accountId) {
      const sessionAccount = await GuestAccountDB.findById(
        sessionIdentity.accountId,
      ).select("+googleSub");
      if (sessionAccount && accountNeedsMigration(sessionAccount)) {
        const emailOwner = await GuestAccountDB.findOne({
          email: normalized,
          _id: { $ne: sessionAccount._id },
        }).select("_id");
        if (emailOwner) {
          return NextResponse.json(
            { message: "Este e-mail já está associado a outra conta" },
            { status: 409 },
          );
        }
        sessionAccount.email = normalized;
        sessionAccount.emailVerified = true;
        if (!sessionAccount.migratedAt) sessionAccount.migratedAt = new Date();
        await sessionAccount.save();
        await backfillGuestAccountRecords(
          String(sessionAccount._id),
          sessionAccount.phone,
        );
        account = sessionAccount;
      }
    }

    if (!account) {
      account = await GuestAccountDB.findOne({ email: normalized }).select(
        "+googleSub",
      );
      if (account) {
        if (account.emailVerified !== true) {
          account.emailVerified = true;
          if (!account.migratedAt) account.migratedAt = new Date();
          await account.save();
        }
      } else {
        account = await GuestAccountDB.create({
          name: "",
          email: normalized,
          emailVerified: true,
          migratedAt: new Date(),
        });
        created = true;
      }
    }

    if (created) {
      await sendGuestWelcomeEmail({ email: normalized, name: account.name });
    }

    const response = NextResponse.json({
      authenticated: true,
      created,
      account: accountForClient(account),
    });
    setGuestSessionCookie(
      response,
      createGuestSessionToken(String(account._id), account.phone, account.email),
    );
    return response;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Este e-mail já está associado a outra conta" },
        { status: 409 },
      );
    }
    console.error("Erro ao validar acesso por e-mail:", error);
    return NextResponse.json(
      { message: "Não foi possível concluir o acesso" },
      { status: 500 },
    );
  }
}
