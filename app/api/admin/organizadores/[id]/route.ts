import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { revokeSubjectSessions } from "@/lib/session";
import UserDB from "@/models/UserDB";

const UpdateAccess = z.object({
  active: z.boolean(),
  reason: z.string().trim().min(5).max(300),
}).strict();

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

    const { id } = await params;
    const data = UpdateAccess.safeParse(await request.json().catch(() => null));
    if (!mongoose.isObjectIdOrHexString(id) || !data.success) {
      return NextResponse.json({ message: "Confira o organizador e o motivo da alteração." }, { status: 400 });
    }
    const { active, reason } = data.data;
    const session = await mongoose.startSession();
    try {
      const result = await session.withTransaction(async () => {
        const organizer = await UserDB.findOne({ _id: id, role: "organizer" }).session(session);
        if (!organizer) return null;
        if (organizer.active !== active) {
          organizer.active = active;
          await organizer.save({ session });
          if (!active) await revokeSubjectSessions("organizer", organizer._id, session);
          await recordAudit({
            actorId: actor.id,
            role: "admin",
            resourceId: organizer._id,
            action: active ? "organizer.reactivate" : "organizer.suspend",
            reason,
          }, session);
        }
        return { id: String(organizer._id), active };
      });
      return result
        ? NextResponse.json(result)
        : NextResponse.json({ message: "Organizador não encontrado." }, { status: 404 });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    console.error("Não foi possível alterar o acesso do organizador", error);
    return NextResponse.json({ message: "Não foi possível alterar o acesso do organizador." }, { status: 500 });
  }
}
