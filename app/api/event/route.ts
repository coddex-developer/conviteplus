import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getAdminSession } from "@/lib/admin-auth";
import { EventSchema } from "@/lib/event-schema";
import { eventSlug } from "@/lib/event-slug";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const actor = await getAdminSession(req);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

  let body: unknown;

  try {
    body = await req.json();
  } catch (error) {
    console.error("Corpo JSON inválido:", error);
    return NextResponse.json(
      { message: "Corpo JSON inválido" },
      { status: 400 },
    );
  }

  const result = EventSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Dados inválidos", issues: result.error.issues },
      { status: 400 },
    );
  }
  if (
    result.data.allowCompanions &&
    result.data.companionPolicy === "custom" &&
    !result.data.companionNotice
  ) {
    return NextResponse.json(
      { message: "Informe o aviso personalizado para acompanhantes" },
      { status: 400 },
    );
  }

  try {
    const event = await withDbTransaction(async (session) => {
      const created = new EventDB(result.data);
      created.slug = eventSlug(created.eventName, String(created._id));
      await created.save({ session });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: created._id, action: "event.create" }, session);
      return created;
    });
    return NextResponse.json(event, { status: 201 });
  } catch (error) {
    console.error("Erro ao salvar evento:", error);
    return NextResponse.json(
      { message: "Erro interno no servidor" },
      { status: 500 },
    );
  }
}