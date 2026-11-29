import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { parseEventUpdate, validOrganizerImage } from "@/lib/event-schema";
import { BillingError } from "@/lib/billing";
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
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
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

    const rawBody = await request.json().catch(() => null);
    const preferredKind = typeof rawBody === "object" && rawBody !== null && "benefitKind" in rawBody &&
      (rawBody.benefitKind === "monthly" || rawBody.benefitKind === "package")
      ? rawBody.benefitKind
      : undefined;
    const eventFields = typeof rawBody === "object" && rawBody !== null
      ? (() => {
          const copy = { ...rawBody } as Record<string, unknown>;
          delete copy.benefitKind;
          return copy;
        })()
      : rawBody;
    const body = parseEventUpdate(eventFields);
    if (!body.success) {
      return NextResponse.json({ message: "Confira as alterações.", issues: body.error.issues }, { status: 400 });
    }
    if (body.data.image && !validOrganizerImage(body.data.image)) {
      return NextResponse.json({
        message: "Confira a imagem de capa.", issues: [{ path: ["image"], message: "Informe um link HTTPS de imagem." }],
      }, { status: 400 });
    }
    const event = await updateOrganizerEvent(scope, id, body.data, preferredKind);
    return event ? NextResponse.json({ event }) : notFound();
  } catch (error) {
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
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
