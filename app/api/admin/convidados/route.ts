import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { PhoneSchema } from "@/lib/phone";
import GuestAccountDB from "@/models/GuestAccountDB";

const CreateGuest = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.union([z.email().trim().toLowerCase().max(254), z.literal("").transform(() => undefined)]),
  phone: z.union([PhoneSchema, z.literal("").transform(() => undefined)]),
}).strict().refine((value) => value.email || value.phone, {
  message: "Informe um e-mail ou telefone.",
  path: ["email"],
});

export async function POST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
    const data = CreateGuest.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Confira os dados do convidado.", issues: data.error.issues }, { status: 400 });

    const guest = await GuestAccountDB.create({
      name: data.data.name,
      email: data.data.email,
      phone: data.data.phone,
      emailVerified: Boolean(data.data.email),
      migratedAt: data.data.email ? new Date() : null,
      active: true,
    });
    await recordAudit({
      actorId: actor.id,
      role: "admin",
      resourceId: guest._id,
      action: "guest.create",
      reason: "Conta criada pelo administrador",
    });
    return NextResponse.json({ id: String(guest._id) }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail ou telefone já está cadastrado." }, { status: 409 });
    }
    console.error("Não foi possível cadastrar o convidado", error);
    return NextResponse.json({ message: "Não foi possível cadastrar o convidado." }, { status: 500 });
  }
}
