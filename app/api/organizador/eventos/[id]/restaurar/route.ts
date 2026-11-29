import { EventPlanLimitError } from "@/lib/billing";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { archiveOrganizerEvent } from "@/lib/organizer-events";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    const event = mongoose.isObjectIdOrHexString(id) ? await archiveOrganizerEvent(scope, id, false) : null;
    return event
      ? NextResponse.json({ event })
      : NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    return NextResponse.json({ message: "Não foi possível restaurar o evento." }, { status: 500 });
  }
}
