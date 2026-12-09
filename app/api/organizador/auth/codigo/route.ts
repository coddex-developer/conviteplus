import { withApiContract, logApiError } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowEmailAuth} from "@/lib/auth-request-guard";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { requestOtp } from "@/lib/guest-otp";

const Email = z.object({ email: z.email().trim().toLowerCase().max(254) }).strict();

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const data = Email.safeParse(await readSmallJson(request,1024));
  if (!data.success) return NextResponse.json({ message: "Informe um e-mail válido." }, { status: 400 });

  try {
    if(!await allowEmailAuth(request,data.data.email,"request"))return NextResponse.json({message:"Muitas tentativas. Aguarde antes de continuar."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
    await dbConnect();
    // Even suspended users can prove email ownership; the verify endpoint still denies a session.
    const outcome = await requestOtp(data.data.email, "organizer_login");
    if (!outcome.ok) {
      return NextResponse.json({ message: outcome.message, retryAfterSec: outcome.retryAfterSec }, { status: outcome.status });
    }

    return NextResponse.json({
      expiresInSec: outcome.expiresInSec,
      retryAfterSec: outcome.retryAfterSec,
      message: "Se o e-mail estiver cadastrado ou puder criar uma conta, você receberá um código de acesso.",
    });
  } catch {
    logApiError("Não foi possível iniciar o acesso de organizador");
    return NextResponse.json({ message: "Não foi possível iniciar o acesso." }, { status: 503 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/auth/codigo", kind: "public",
  body: { type: "json", maxBytes: 1024 }, origin: "same-origin",
  rate: "handler",
  reason: "allowEmailAuth aplica limites de IP e endereço, além de prazo e tentativas de OTP.",
}, handlePOST);
