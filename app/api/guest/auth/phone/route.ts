import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json(
    { message: "O acesso por telefone foi encerrado. Use o e-mail ou o Google já vinculado à sua conta." },
    { status: 410 },
  );
}
