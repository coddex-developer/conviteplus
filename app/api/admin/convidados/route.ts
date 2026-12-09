import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { withDbTransaction } from "@/lib/db-transaction";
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

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
    const data = CreateGuest.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Confira os dados do convidado.", issues: data.error.issues }, { status: 400 });

    const guest = await withDbTransaction(async (session) => {
      const account = await new GuestAccountDB({
        name: data.data.name,
        email: data.data.email,
        phone: data.data.phone,
        emailVerified: Boolean(data.data.email),
        migratedAt: data.data.email ? new Date() : null,
        active: true,
      }).save({ session });
      await recordAudit({
        actorId: actor.id,
        role: "admin",
        resourceId: account._id,
        action: "guest.create",
        reason: "Conta criada pelo administrador",
      }, session);
      return account;
    });
    return NextResponse.json({ id: String(guest._id) }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail ou telefone já está cadastrado." }, { status: 409 });
    }
    logApiError("/api/admin/convidados");
    return NextResponse.json({ message: "Não foi possível cadastrar o convidado." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/convidados", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
