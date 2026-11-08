import {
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
    return NextResponse.json(
      { message: "Corpo JSON inválido" },
      { status: 400 },
    );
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
    let account = await GuestAccountDB.findOne({ phone: result.data.phone });
    let created = false;
    if (!account) {
      try {
        account = await GuestAccountDB.create({
          phone: result.data.phone,
          name: "Convidado",
        });
        created = true;
      } catch (error) {
        if (
          typeof error !== "object" ||
          error === null ||
          !("code" in error) ||
          error.code !== 11000
        ) {
          throw error;
        }
        account = await GuestAccountDB.findOne({ phone: result.data.phone });
        if (!account) throw error;
      }
    }

    const response = NextResponse.json({
      authenticated: true,
      created,
      name: account.name,
    });
    setGuestSessionCookie(
      response,
      createGuestSessionToken(String(account._id), account.phone),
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
