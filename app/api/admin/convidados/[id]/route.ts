import { withApiContract, logApiError } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { sendAccountAccessEmail } from "@/lib/account-access-email";
import { recordAudit } from "@/lib/audit";
import { PhoneSchema } from "@/lib/phone";
import { revokeSubjectSessions } from "@/lib/session";
import GuestAccountDB from "@/models/GuestAccountDB";

const UpdateGuest = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.union([z.email().trim().toLowerCase().max(254), z.literal("").transform(() => null)]).optional(),
  phone: z.union([PhoneSchema, z.literal("").transform(() => null)]).optional(),
  active: z.boolean().optional(),
  reason: z.string().trim().min(5).max(300),
}).strict().refine((value) => value.name !== undefined || value.email !== undefined || value.phone !== undefined || value.active !== undefined, {
  message: "Informe uma alteração.",
});

async function handlePATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
    const { id } = await params;
    const data = UpdateGuest.safeParse(await request.json().catch(() => null));
    if (!mongoose.isObjectIdOrHexString(id) || !data.success) {
      return NextResponse.json({ message: "Confira os dados do convidado.", issues: data.success ? undefined : data.error.issues }, { status: 400 });
    }
    const session = await mongoose.startSession();
    try {
      const guest = await session.withTransaction(async () => {
        const account = await GuestAccountDB.findById(id).session(session);
        if (!account) return null;
        const accessChanged = data.data.active !== undefined && account.active !== data.data.active;
        const noticeEmail = account.emailVerified ? account.email : null;
        if (data.data.name !== undefined) account.name = data.data.name;
        if (data.data.email !== undefined) {
          const emailChanged = (account.email ?? null) !== data.data.email;
          account.email = data.data.email ?? undefined;
          account.pendingEmail = undefined;
          if (emailChanged) account.emailVerified = false;
          if (data.data.email && !account.migratedAt) account.migratedAt = new Date();
        }
        if (data.data.phone !== undefined) account.phone = data.data.phone ?? undefined;
        if (data.data.active !== undefined && accessChanged) {
          account.active = data.data.active;
          if (!account.active) await revokeSubjectSessions("guest", account._id, session);
        }
        await account.save({ session });
        await recordAudit({
          actorId: actor.id,
          role: "admin",
          resourceId: account._id,
          action: !accessChanged ? "guest.update" : data.data.active ? "guest.reactivate" : "guest.suspend",
          reason: data.data.reason,
        }, session);
        return { account, accessChanged, noticeEmail };
      });
      if (!guest) return NextResponse.json({ message: "Convidado não encontrado." }, { status: 404 });
      const notification = guest.accessChanged ? await sendAccountAccessEmail({ role: "guest", email: guest.noticeEmail, active: guest.account.active }) : undefined;
      return NextResponse.json({ id, active: guest.account.active, name: guest.account.name, notification });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail ou telefone já está cadastrado." }, { status: 409 });
    }
    logApiError("/api/admin/convidados/[id]");
    return NextResponse.json({ message: "Não foi possível atualizar o convidado." }, { status: 500 });
  }
}

async function handleDELETE() {
  return NextResponse.json({ message: "A exclusão administrativa de contas está desabilitada." }, { status: 403 });
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/convidados/[id]", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/admin/convidados/[id]", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handleDELETE);
