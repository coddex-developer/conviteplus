import { allowedNewEventCover } from "@/lib/cloudinary-upload-policy";
import { claimEventImages, ImageOwnershipError } from "@/lib/managed-event-images";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getAdminSession } from "@/lib/admin-auth";
import { EventSchema } from "@/lib/event-schema";
import { eventSlug } from "@/lib/event-slug";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";

async function handlePOST(req: NextRequest) {
  const actor = await getAdminSession(req);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    logApiError("/api/event");
    return NextResponse.json(
      { message: "Corpo JSON inválido" },
      { status: 400 },
    );
  }

  const result = EventSchema.strict().safeParse(body);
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

  if (!allowedNewEventCover(result.data.image)) return NextResponse.json({ message: "Envie a imagem pelo dispositivo ou use uma imagem do catálogo." }, { status: 400 });
  try {
    const event = await withDbTransaction(async (session) => {
      const created = new EventDB(result.data);
      created.slug = eventSlug(created.eventName, String(created._id));
      await claimEventImages(result.data, { type: "admin", id: actor.id }, String(created._id), session);
      await created.save({ session });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: created._id, action: "event.create" }, session);
      return created;
    });
    return NextResponse.json(event, { status: 201 });
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    logApiError("/api/event");
    return NextResponse.json(
      { message: "Erro interno no servidor" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/event",
  kind: "private",
  authorize: async (request) => { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 196608 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePOST);
