import {
  accountNeedsMigration,
  createGuestSessionToken,
  setGuestSessionCookie,
} from "@/lib/guest-auth";
import { PhoneSchema } from "@/lib/phone";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const PhoneLoginSchema = z
  .object({
    phone: PhoneSchema,
  })
  .strict();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = PhoneLoginSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe um telefone válido com DDD" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const account = await GuestAccountDB.findOne({
      phone: result.data.phone,
    }).select("+googleSub");

    if (!account) {
      return NextResponse.json(
        {
          message:
            "Não encontramos uma conta com este telefone. Acesse com seu e-mail ou Google.",
        },
        { status: 404 },
      );
    }

    const migrationRequired = accountNeedsMigration(account);
    const response = NextResponse.json({
      authenticated: true,
      migrationRequired,
      name: account.name,
    });
    setGuestSessionCookie(
      response,
      createGuestSessionToken(String(account._id), account.phone, account.email),
    );
    return response;
  } catch (error) {
    console.error("Erro ao acessar a conta de convidado por telefone:", error);
    return NextResponse.json(
      { message: "Não foi possível acessar a conta de convidado" },
      { status: 500 },
    );
  }
}

