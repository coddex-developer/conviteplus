import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import RSVPDB from "@/models/RSVPDB";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";
import { isEventPublicationActive } from "@/lib/billing";

export async function POST(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  try {
    await dbConnect();
    const lookup = { accountId: identity.accountId };
    const responses = lookup
      ? await RSVPDB.find(lookup).sort({ createdAt: -1 }).lean()
      : [];
    const eventIds = responses.map((response) => response.eventId);
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("organizationId billingGrant published eventName dateOfEvent timeOfEvent city state allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline")
      .lean();
    const activeEvents = [];
    for (const event of events) {
      if (event.published !== false && await isEventPublicationActive(event)) activeEvents.push(event);
    }
    const eventsById = new Map(activeEvents.map((event) => [String(event._id), event]));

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
            childCompanionCount: response.childCompanionCount ?? 0,
            event: confirmationDeadlinePassed(event.rsvpDeadline) ? closedInvitationSummary(event) : event,
          },
        ];
      }),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Erro ao buscar confirmações:", error);
    return NextResponse.json(
      { message: "Não foi possível localizar suas confirmações" },
      { status: 500 },
    );
  }
}
