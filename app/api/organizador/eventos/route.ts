import { EventPlanLimitError } from "@/lib/billing";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { EventSchema, validOrganizerImage } from "@/lib/event-schema";
import { invitationDesignSchema } from "@/lib/invitation-design";
import { featureEnabled } from "@/lib/feature-flags";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { createOrganizerEvent, listOrganizerEvents, MissingCompanionNoticeError } from "@/lib/organizer-events";

const CreateEvent = EventSchema.omit({ published: true }).extend({
  image: EventSchema.shape.image.refine(validOrganizerImage, { message: "Informe um link HTTPS de imagem." }),
  design: invitationDesignSchema.optional(),
}).strict();

export async function GET(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();

    const before = request.nextUrl.searchParams.get("antes") ?? undefined;
    if (before && !mongoose.isObjectIdOrHexString(before)) {
      return NextResponse.json({ message: "Cursor de paginação inválido." }, { status: 400 });
    }
    const result = await listOrganizerEvents(scope, {
      before,
      archived: request.nextUrl.searchParams.get("arquivados") === "1",
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Não foi possível listar os eventos do organizador", error);
    return NextResponse.json({ message: "Não foi possível listar os eventos." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const body = CreateEvent.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json({ message: "Confira os dados do evento.", issues: body.error.issues }, { status: 400 });
    }
    const { design, ...fields } = body.data;
    if (design && !(await featureEnabled("inviteEditor"))) {
      return NextResponse.json({ message: "A personalização de convites está indisponível." }, { status: 403 });
    }
    const event = await createOrganizerEvent(scope, fields, design);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (error instanceof MissingCompanionNoticeError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    console.error("Não foi possível criar o evento do organizador", error);
    return NextResponse.json({ message: "Não foi possível criar o evento." }, { status: 500 });
  }
}
