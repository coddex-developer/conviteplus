import { withApiContract, logApiError } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { sendAccountAccessEmail } from "@/lib/account-access-email";
import { recordAudit } from "@/lib/audit";
import { revokeSubjectSessions } from "@/lib/session";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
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

async function handleDELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) {
      return NextResponse.json({ message: "Organizador inválido." }, { status: 400 });
    }

    const session = await mongoose.startSession();
    try {
      const result = await session.withTransaction(async () => {
        const organizer = await UserDB.findOne({ _id: id, role: "organizer" }).session(session);
        if (!organizer) return { status: 404 as const };
        const memberships = await OrganizationMemberDB
          .find({ userId: organizer._id, role: "owner" })
          .select("organizationId")
          .session(session)
          .lean();
        for (const membership of memberships) {
          const anotherOwner = await OrganizationMemberDB.exists({
            organizationId: membership.organizationId,
            role: "owner",
            userId: { $ne: organizer._id },
          }).session(session);
          if (!anotherOwner) return { status: 409 as const };
        }
        await recordAudit({
          actorId: actor.id,
          role: "admin",
          resourceId: organizer._id,
          action: "organizer.delete",
          reason: "Conta removida pelo administrador",
        }, session);
        await OrganizationMemberDB.deleteMany({ userId: organizer._id }, { session });
        await revokeSubjectSessions("organizer", organizer._id, session);
        await UserDB.deleteOne({ _id: organizer._id }, { session });
        return { status: 200 as const };
      });
      if (result.status === 404) return NextResponse.json({ message: "Organizador não encontrado." }, { status: 404 });
      if (result.status === 409) return NextResponse.json({ message: "Este organizador é o único proprietário de uma organização. Transfira a propriedade antes de excluir." }, { status: 409 });
      return NextResponse.json({ deleted: true });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail já está cadastrado." }, { status: 409 });
    }
    logApiError("/api/admin/organizadores/[id]");
    return NextResponse.json({ message: "Não foi possível excluir o organizador." }, { status: 500 });
  }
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
