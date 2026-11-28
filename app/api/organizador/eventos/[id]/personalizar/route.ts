import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { featureEnabled } from "@/lib/feature-flags";
import { invitationDesignSchema } from "@/lib/invitation-design";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import EventDB from "@/models/EventDB";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";

const Save = z.discriminatedUnion("action", [
  z.object({ action: z.literal("draft"), version: z.number().int().nonnegative(), design: invitationDesignSchema }).strict(),
  z.object({ action: z.literal("publish"), version: z.number().int().nonnegative(), design: invitationDesignSchema }).strict(),
  z.object({ action: z.literal("restore"), version: z.number().int().nonnegative(), revision: z.number().int().positive() }).strict(),
]);

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!(await featureEnabled("inviteEditor"))) return NextResponse.json({ message: "O editor está desativado." }, { status: 403 });
    const { id } = await params;
    const parsed = Save.safeParse(await request.json().catch(() => null));
    if (!/^[a-f0-9]{24}$/i.test(id) || !parsed.success) return NextResponse.json({ message: "Confira os blocos do convite." }, { status: 400 });
    const data = parsed.data;
    const result = await withDbTransaction(async (session) => {
      const target = { _id: id, organizationId: scope.organizationId, archivedAt: null };
      const event = await EventDB.findOne(target).select("invitationVersion").session(session);
      if (!event) return "missing";
      if ((event.invitationVersion ?? 0) !== data.version) return "conflict";
      const source = data.action === "restore"
        ? invitationDesignSchema.safeParse((await InvitationRevisionDB.findOne({ eventId: event._id, number: data.revision }).session(session))?.design)
        : { success: true as const, data: data.design };
      if (!source.success) return "missing";
      const version = data.version + 1;
      const updated = await EventDB.updateOne({
        ...target, ...(data.version === 0 ? { $or: [{ invitationVersion: 0 }, { invitationVersion: null }] } : { invitationVersion: data.version }),
      }, { $set: { invitationVersion: version, invitationDraft: source.data, ...(data.action === "publish" ? { invitationPublished: source.data } : {}) } }, { session });
      if (!updated.modifiedCount) return "conflict";
      await new InvitationRevisionDB({ eventId: event._id, number: version, design: source.data, action: data.action, authorId: scope.userId }).save({ session });
      await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: event._id, action: `invitation.design_${data.action}` }, session);
      return { version, design: source.data };
    });
    if (result === "missing") return NextResponse.json({ message: "Evento ou revisão não encontrado." }, { status: 404 });
    if (result === "conflict") return NextResponse.json({ message: "O convite foi alterado em outra sessão. Atualize a página antes de salvar." }, { status: 409 });
    return NextResponse.json(result);
  } catch { return NextResponse.json({ message: "Não foi possível salvar o convite." }, { status: 500 }); }
}
