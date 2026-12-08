import { readGuestListCursor, encodeGuestCursor, guestCursorFilter, guestPagePosition } from "@/features/guest/server/list-pagination";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import RSVPDB from "@/models/RSVPDB";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";
import { isEventPublicationActive } from "@/lib/billing";

async function handlePOST(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  let cursor;
  try { cursor = readGuestListCursor(request.nextUrl.searchParams.get("cursor")); }
  catch { return NextResponse.json({ code: "INVALID_QUERY", message: "Histórico inválido." }, { status: 400 }); }
  try {
    await dbConnect();
    const lookup = { accountId: identity.accountId, ...guestCursorFilter("createdAt", cursor) };
    const rows = await RSVPDB.find(lookup).sort({ createdAt: -1, _id: -1 }).limit(101).lean();
    const responses = rows.slice(0, 100);
    const nextCursor = rows.length > 100 ? encodeGuestCursor(guestPagePosition(responses[99], "createdAt")) : null;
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
      { headers: { "Cache-Control": "private, no-store", ...(nextCursor ? { "X-Next-Cursor": nextCursor } : {}) } },
    );
  } catch {
    logApiError("/api/rsvp/lookup");
    return NextResponse.json(
      { message: "Não foi possível localizar suas confirmações" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/rsvp/lookup",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePOST);
