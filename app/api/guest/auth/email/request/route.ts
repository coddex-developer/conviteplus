import { requestOtp } from "@/lib/guest-otp";
import { OTP_PURPOSES } from "@/models/GuestOtpDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const RequestOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => z.email().safeParse(value).success, {
      message: "Informe um e-mail válido",
    }),
  purpose: z.enum(OTP_PURPOSES).default("login"),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = RequestOtpSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: result.error.issues[0]?.message ?? "Informe um e-mail válido" },
      { status: 400 },
    );
  }

  const outcome = await requestOtp(result.data.email, result.data.purpose);
  if (!outcome.ok) {
    return NextResponse.json(
      { message: outcome.message, retryAfterSec: outcome.retryAfterSec },
      { status: outcome.status },
    );
  }

  return NextResponse.json({
    message: "Código enviado para o seu e-mail",
    retryAfterSec: outcome.retryAfterSec,
    expiresInSec: outcome.expiresInSec,
  });
}
