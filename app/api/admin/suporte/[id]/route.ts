
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import SupportTicketDB from "@/models/SupportTicketDB";

const answerSchema = z.object({
  answer: z.string().trim().min(3).max(4000),
  status: z.enum(["answered", "resolved"]),
}).strict();

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const { id } = await params;
    const body = answerSchema.safeParse(await request.json().catch(() => null));
    if (!body.success || !/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ message: "Informe uma resposta válida." }, { status: 400 });
    const updated = await withDbTransaction(async (session) => {
      const ticket = await SupportTicketDB.findByIdAndUpdate(id, { $set: body.data }, { session, new: true, runValidators: true });
      if (!ticket) return false;
      await recordAudit({ actorId: actor.id, role: "admin", organizationId: ticket.organizationId, resourceId: ticket._id, action: `support.${ticket.status}` }, session);
      return true;
    });
    return updated ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "Chamado não encontrado." }, { status: 404 });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar o chamado." }, { status: 500 });
  }
}
