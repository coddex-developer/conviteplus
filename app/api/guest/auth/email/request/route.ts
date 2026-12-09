import { withApiContract } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowEmailAuth} from "@/lib/auth-request-guard";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import { requestOtp } from "@/lib/guest-otp";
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
  purpose: z.literal("login").default("login"),
}).strict();

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const body=await readSmallJson(request,2048);

  const result = RequestOtpSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: result.error.issues[0]?.message ?? "Informe um e-mail válido" },
      { status: 400 },
    );
  }

  try{if(!await allowEmailAuth(request,result.data.email,"request"))return NextResponse.json({message:"Muitas tentativas. Aguarde antes de continuar."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Autenticação temporariamente indisponível."},{status:503});}
  const outcome = await requestOtp(result.data.email, "login");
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

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/auth/email/request",
  kind: "public",
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: "handler",
  reason: "allowEmailAuth enforces IP, email and global atomic rate limits; guest-otp enforces cooldown, expiry and single-use proof in handler."
}, handlePOST);
