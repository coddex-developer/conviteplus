import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { parseEventUpdate, validOrganizerImage } from "@/lib/event-schema";
import { EventPlanLimitError } from "@/lib/billing";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { archiveOrganizerEvent, getOrganizerEvent, MissingCompanionNoticeError, updateOrganizerEvent } from "@/lib/organizer-events";

type Context = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
}

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const event = await getOrganizerEvent(scope, id);
    return event
      ? NextResponse.json({ event }, { headers: { "Cache-Control": "private, no-store" } })
      : notFound();
  } catch (error) {
    console.error("Não foi possível consultar o evento do organizador", error);
    return NextResponse.json({ message: "Não foi possível consultar o evento." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const body = parseEventUpdate(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json({ message: "Confira as alterações.", issues: body.error.issues }, { status: 400 });
    }
    if (body.data.image && !validOrganizerImage(body.data.image)) {
      return NextResponse.json({
        message: "Confira a imagem de capa.", issues: [{ path: ["image"], message: "Informe um link HTTPS de imagem." }],
      }, { status: 400 });
    }
    const event = await updateOrganizerEvent(scope, id, body.data);
    return event ? NextResponse.json({ event }) : notFound();
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message, code: "plan_limit" }, { status: 409 });
    if (error instanceof MissingCompanionNoticeError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    console.error("Não foi possível atualizar o evento do organizador", error);
    return NextResponse.json({ message: "Não foi possível atualizar o evento." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const event = await archiveOrganizerEvent(scope, id);
    return event ? NextResponse.json({ event }) : notFound();
  } catch (error) {
    console.error("Não foi possível arquivar o evento do organizador", error);
    return NextResponse.json({ message: "Não foi possível arquivar o evento." }, { status: 500 });
  }
}
