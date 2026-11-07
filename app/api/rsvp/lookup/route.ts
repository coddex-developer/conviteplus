import dbConnect from "@/lib/mongodb";
import { getGuestSessionPhone, guestAuthorizationError } from "@/lib/guest-auth";
import RSVPDB from "@/models/RSVPDB";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const phone = getGuestSessionPhone(request);
  if (!phone) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const responses = await RSVPDB.find({ phone })
      .sort({ createdAt: -1 })
      .lean();
    const eventIds = responses.map((response) => response.eventId);
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent timeOfEvent city state allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline")
      .lean();
    const eventsById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json(
      responses.flatMap((response) => {
        const event = eventsById.get(String(response.eventId));
        if (!event) return [];
        return [
          {
            _id: String(response._id),
            eventId: String(response.eventId),
            name: response.name,
            status: response.status,
            companionCount: response.companionCount,
            event,
          },
        ];
      }),
    );
  } catch (error) {
    console.error("Erro ao buscar confirmações por telefone:", error);
    return NextResponse.json(
      { message: "Não foi possível localizar suas confirmações" },
      { status: 500 },
    );
  }
}
