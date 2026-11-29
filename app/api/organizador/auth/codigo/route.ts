import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { requestOtp } from "@/lib/guest-otp";
import UserDB from "@/models/UserDB";

const Email = z.object({ email: z.email().trim().toLowerCase().max(254) }).strict();

export async function POST(request: NextRequest) {
  const data = Email.safeParse(await request.json().catch(() => null));
  if (!data.success) return NextResponse.json({ message: "Informe um e-mail válido." }, { status: 400 });

  try {
    await dbConnect();
    const organizer = await UserDB.exists({ role: "organizer", login: data.data.email, active: true });
    const outcome = organizer ? await requestOtp(data.data.email, "organizer_login") : null;
    if (outcome && !outcome.ok) {
      return NextResponse.json({ message: outcome.message, retryAfterSec: outcome.retryAfterSec }, { status: outcome.status });
    }

    return NextResponse.json({
      expiresInSec: outcome?.expiresInSec ?? 600,
      retryAfterSec: outcome?.retryAfterSec ?? 60,
      message: "Se o e-mail estiver cadastrado, você receberá um código de acesso. Aguarde um minuto antes de tentar novamente.",
    });
  } catch (error) {
    console.error("Não foi possível iniciar o acesso de organizador", error);
    return NextResponse.json({ message: "Não foi possível iniciar o acesso." }, { status: 503 });
  }
}
