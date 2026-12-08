import { withApiContract, logApiError } from "@/shared/http/contract";
import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { isEventPublicationActive } from "@/lib/billing";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { getOrganizerPublicContact } from "@/lib/organizer-public-contact";

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const lookup = { accountId: identity.accountId };
    const [event, response] = await Promise.all([
      EventDB.findById(id)
        .select(
          "organizationId billingGrant published image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline invitationPublished invitationDraft invitationVersion archivedAt",
        )
        .lean(),
      lookup
        ? RSVPDB.findOne({ eventId: id, ...lookup })
            .select("name status companionCount childCompanionCount answers")
            .lean()
        : null,
    ]);

    if (!event || event.archivedAt || event.published === false || !(await isEventPublicationActive(event)) || !response) {
      return NextResponse.json(
        { message: "Este evento não está na sua lista" },
        { status: 404 },
      );
    }

    if (confirmationDeadlinePassed(event.rsvpDeadline)) return NextResponse.json({ event: closedInvitationSummary(event), response: null }, { headers: { "Cache-Control": "private, no-store" } });
    const publicContactPhone = await getOrganizerPublicContact(event.organizationId);
    if (confirmationDeadlinePassed(event.rsvpDeadline)) return NextResponse.json({ event: closedInvitationSummary(event), response: null }, { headers: { "Cache-Control": "private, no-store" } });
    const { invitationPublished, invitationDraft, invitationVersion, ...publicEvent } = event;
    return NextResponse.json({
      event: {
        ...publicEvent,
        publicContactPhone,
        _id: String(event._id),
        locationUrl: event.locationUrl ?? "",
        companionNotice: event.companionNotice ?? "",
        allowCompanions: event.allowCompanions === true,
        maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        rsvpDeadline: event.rsvpDeadline ?? null,
        invitationDesign: invitationDesignForClient(invitationPublished ?? (invitationVersion === 0 ? invitationDraft : null)),
      },
      response: {
        ...response,
        answers: response.answers instanceof Map ? Object.fromEntries(response.answers) : response.answers ?? {},
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    logApiError("/api/guest/events/[id]");
    return NextResponse.json(
      { message: "Não foi possível carregar os detalhes do evento" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/events/[id]",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "none",
  rate: { limit: 120, seconds: 60 }
}, handleGET);
