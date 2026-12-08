import { withApiContract } from "@/shared/http/contract";
import { NextResponse } from "next/server";

function handlePOST() {
  return NextResponse.json(
    { message: "O acesso por telefone foi encerrado. Use o e-mail ou o Google já vinculado à sua conta." },
    { status: 410 },
  );
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/auth/phone",
  kind: "public",
  body: { type: "raw", maxBytes: 2048 },
  origin: "none",
  rate: "none",
  reason: "Bounded stateless or bundled public response; preserve availability without a database rate dependency."
}, handlePOST);
