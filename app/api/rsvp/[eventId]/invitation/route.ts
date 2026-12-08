import { withApiContract, logApiError } from "@/shared/http/contract";
import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import dbConnect from "@/lib/mongodb";
import { resolveInvitation } from "@/lib/individual-invitations";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { getOrganizerPublicContact } from "@/lib/organizer-public-contact";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";
import { isEventPublicationActive } from "@/lib/billing";

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (!(await resolveInvitation(eventId, request.headers.get("X-Invitation-Token")))) {
      return NextResponse.json({ message: "Link de convite inválido" }, { status: 404, headers });
    }
    await dbConnect();
    const event = await EventDB.findOne({ _id: eventId, archivedAt: null, published: true, ticketingMode: { $ne: true } })
      .select("organizationId billingGrant published image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowOpenList allowCompanions maxCompanionsPerGuest rsvpDeadline invitationPublished invitationDraft invitationVersion allowRsvpChanges")
      .lean();
    if (!event || !(await isEventPublicationActive(event))) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404, headers });
    }

    if (confirmationDeadlinePassed(event.rsvpDeadline)) return NextResponse.json(closedInvitationSummary(event), { headers });
    const publicContactPhone = await getOrganizerPublicContact(event.organizationId);
    if (confirmationDeadlinePassed(event.rsvpDeadline)) return NextResponse.json(closedInvitationSummary(event), { headers });
    const { invitationPublished, invitationDraft, invitationVersion, ...publicEvent } = event;
    return NextResponse.json({
      ...publicEvent,
        publicContactPhone,
      invitationDesign: invitationDesignForClient(invitationPublished ?? (invitationVersion === 0 ? invitationDraft : null)),
      _id: String(event._id),
      locationUrl: event.locationUrl ?? "",
      companionNotice: event.companionNotice ?? "",
      allowOpenList: event.allowOpenList !== false,
      allowCompanions: event.allowCompanions === true,
      maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
      rsvpDeadline: event.rsvpDeadline ?? null,
      deadlinePassed: Boolean(event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()),
    }, { headers });
  } catch {
    logApiError("/api/rsvp/[eventId]/invitation");
    return NextResponse.json({ message: "Não foi possível carregar o convite" }, { status: 500, headers });
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/rsvp/[eventId]/invitation",
  kind: "capability",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 }
}, handleGET);
