import { withApiContract, logApiError } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowEmailAuth} from "@/lib/auth-request-guard";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import {
  accountNeedsMigration,
} from "@/lib/guest-auth";
import { normalizeOtpEmail, verifyOtp } from "@/lib/guest-otp";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";
import { issueSession } from "@/lib/session";
import { issueSuspendedSession } from "@/lib/suspended-session";
import * as z from "zod";

const VerifyOtpSchema = z.object({
  email: z.string().trim().max(254),
  code: z.string().trim().regex(/^\d{6}$/),
  purpose: z.literal("login").default("login"),
}).strict();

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

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const body=await readSmallJson(request,2048);

  const result = VerifyOtpSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe o e-mail e o código de seis dígitos" },
      { status: 400 },
    );
  }

  try{if(!await allowEmailAuth(request,result.data.email,"verify"))return NextResponse.json({message:"Muitas tentativas. Aguarde antes de continuar."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Autenticação temporariamente indisponível."},{status:503});}
  const normalized = normalizeOtpEmail(result.data.email);
  const verification = await verifyOtp(normalized, "login", result.data.code);
  if (!verification.ok) {
    return NextResponse.json({ message: verification.message }, { status: 401 });
  }

  try {
    await dbConnect();

    let account = await GuestAccountDB.findOne({ email: normalized }).select("+googleSub");
    const created = !account;

    if (account?.active === false) {
      const response = NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
      if (account.emailVerified === true) await issueSuspendedSession(response, "guest", String(account._id));
      return response;
    }
    if (account && account.emailVerified !== true) {
      return NextResponse.json(
        { message: "Este e-mail ainda precisa ser verificado nas configurações da conta. Se você perdeu o acesso, fale com o organizador." },
        { status: 403 },
      );
    }
    if (!account) {
      account = await GuestAccountDB.create({
        name: "",
        email: normalized,
        emailVerified: true,
        migratedAt: new Date(),
        active: true,
      });
    }

    if (created) {
      await sendGuestWelcomeEmail({ email: normalized, name: account.name });
    }

    const response = NextResponse.json({
      authenticated: true,
      created,
      account: accountForClient(account),
    });
    await issueSession(response, "guest", String(account._id));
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
    logApiError("/api/guest/auth/email/verify");
    return NextResponse.json(
      { message: "Não foi possível concluir o acesso" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/auth/email/verify",
  kind: "public",
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: "handler",
  reason: "allowEmailAuth enforces IP, email and global atomic rate limits; guest-otp enforces cooldown, expiry and single-use proof in handler."
}, handlePOST);
