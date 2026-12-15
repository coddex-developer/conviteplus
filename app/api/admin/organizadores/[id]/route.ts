import { withApiContract, logApiError } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { sendAccountAccessEmail } from "@/lib/account-access-email";
import { recordAudit } from "@/lib/audit";
import { revokeSubjectSessions } from "@/lib/session";
import UserDB from "@/models/UserDB";

const UpdateAccess = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.email().trim().toLowerCase().max(254).optional(),
  active: z.boolean().optional(),
  reason: z.string().trim().min(5).max(300),
}).strict().refine((value) => value.name !== undefined || value.email !== undefined || value.active !== undefined, {
  message: "Informe uma alteração.",
});

async function handlePATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

    const { id } = await params;
    const data = UpdateAccess.safeParse(await request.json().catch(() => null));
    if (!mongoose.isObjectIdOrHexString(id) || !data.success) {
      return NextResponse.json({ message: "Confira o organizador e o motivo da alteração." }, { status: 400 });
    }
    const { active, email, name, reason } = data.data;
    const session = await mongoose.startSession();
    try {
      const result = await session.withTransaction(async () => {
        const organizer = await UserDB.findOne({ _id: id, role: "organizer" }).session(session);
        if (!organizer) return null;
        const accessChanged = active !== undefined && organizer.active !== active;
        const noticeEmail = organizer.emailVerifiedAt ? organizer.login : null;
        if (name !== undefined) organizer.name = name;
        if (email !== undefined && email !== organizer.login) { organizer.login = email; organizer.emailVerifiedAt = null; }
        if (active !== undefined && accessChanged) {
          organizer.active = active;
          if (!active) await revokeSubjectSessions("organizer", organizer._id, session);
        }
        await organizer.save({ session });
        await recordAudit({
          actorId: actor.id,
          role: "admin",
          resourceId: organizer._id,
          action: !accessChanged
            ? "organizer.update"
            : active ? "organizer.reactivate" : "organizer.suspend",
          reason,
        }, session);
        return { id: String(organizer._id), active: organizer.active, name: organizer.name, email: organizer.login, accessChanged, noticeEmail };
      });
      if (!result) return NextResponse.json({ message: "Organizador não encontrado." }, { status: 404 });
      const { accessChanged, noticeEmail, ...profile } = result;
      const notification = accessChanged ? await sendAccountAccessEmail({ role: "organizer", email: noticeEmail, active: profile.active }) : undefined;
      return NextResponse.json({ ...profile, notification });
    } finally {
      await session.endSession();
    }
  } catch  {
    logApiError("/api/admin/organizadores/[id]");
    return NextResponse.json({ message: "Não foi possível alterar o acesso do organizador." }, { status: 500 });
  }
}

async function handleDELETE() {
  return NextResponse.json({ message: "A exclusão administrativa de contas está desabilitada." }, { status: 403 });
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/organizadores/[id]", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/admin/organizadores/[id]", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handleDELETE);
