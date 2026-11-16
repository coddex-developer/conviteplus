import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { guestLookupFilter } from "@/lib/guest-account";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const lookup = guestLookupFilter(identity);
    const [event, response] = await Promise.all([
      EventDB.findById(id)
        .select(
          "image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline",
        )
        .lean(),
      lookup
        ? RSVPDB.findOne({ eventId: id, ...lookup })
            .select("name status companionCount")
            .lean()
        : null,
    ]);

    if (!event || !response) {
      return NextResponse.json(
        { message: "Este evento não está na sua lista" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      event: {
        ...event,
        _id: String(event._id),
        locationUrl: event.locationUrl ?? "",
        companionNotice: event.companionNotice ?? "",
        allowCompanions: event.allowCompanions === true,
        maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        rsvpDeadline: event.rsvpDeadline ?? null,
      },
      response,
    });
  } catch (error) {
    console.error("Erro ao carregar detalhes do evento do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os detalhes do evento" },
      { status: 500 },
    );
  }
}
