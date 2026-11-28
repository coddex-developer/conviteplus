import dbConnect from "@/lib/mongodb";
import { isValidInvitationToken } from "@/lib/invitation-token";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isValidInvitationToken(eventId, request.headers.get("X-Invitation-Token"))) {
    return NextResponse.json({ message: "Link de convite inválido" }, { status: 404, headers });
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(eventId)
      .select("image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowOpenList allowCompanions maxCompanionsPerGuest rsvpDeadline")
      .lean();
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404, headers });
    }

    return NextResponse.json({
      ...event,
      _id: String(event._id),
      locationUrl: event.locationUrl ?? "",
      companionNotice: event.companionNotice ?? "",
      allowOpenList: event.allowOpenList !== false,
      allowCompanions: event.allowCompanions === true,
      maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
      rsvpDeadline: event.rsvpDeadline ?? null,
      deadlinePassed: Boolean(event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()),
    }, { headers });
  } catch (error) {
    console.error("Erro ao carregar convite:", error);
    return NextResponse.json({ message: "Não foi possível carregar o convite" }, { status: 500, headers });
  }
}
