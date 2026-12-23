import { withDbTransaction } from "@/lib/db-transaction";
import { parseEventDateTime } from "@/lib/timezone";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import GiftItemDB from "@/models/GiftItemDB";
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

async function leaveEvent(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const { id } = await params;
  const responseId = request.nextUrl.searchParams.get("response");
  if (!mongoose.isObjectIdOrHexString(id) || !responseId || !mongoose.isObjectIdOrHexString(responseId)) {
    return NextResponse.json({ message: "Convite inválido." }, { status: 400 });
  }
  const owner = { eventId: id, accountId: identity.accountId };
  const scope = { ...owner, _id: responseId, hiddenByGuest: { $ne: true } };
  const result = await withDbTransaction(async session => {
    const row = await RSVPDB.findOne(scope).select("checkedInAt").session(session);
    if (!row) return "missing";
    const event = await EventDB.findById(id).select("dateOfEvent timeOfEvent").session(session);
    if (!event) return "missing";
    const start = parseEventDateTime(event.dateOfEvent ?? "", event.timeOfEvent || "23:59");
    if (row.checkedInAt || (start && start.getTime() <= Date.now())) {
      await RSVPDB.updateOne(scope, { $set: { hiddenByGuest: true } }, { session, timestamps: false });
      await ParticipationRequestDB.updateMany(owner, { $set: { hiddenByGuest: true } }, { session, timestamps: false });
      return "hidden";
    }
    // A rescheduled event needs a new confirmation before cancelling attendance.
    if (request.nextUrl.searchParams.get("mode") !== "leave") return "changed";
    const removed = await RSVPDB.deleteOne({ ...scope, checkedInAt: null }, { session });
    if (!removed.deletedCount) return "changed";
    await IndividualInvitationDB.deleteMany({ eventId: id, guestId: row._id }, { session });
    await ParticipationRequestDB.deleteMany({ ...owner, status: { $in: ["approved", "pending"] } }, { session });
    const reservations = { $or: [{ accountId: owner.accountId }, { guestId: row._id, accountId: null }] };
    await GiftItemDB.updateMany(
      { eventId: id, reservations: { $elemMatch: reservations } },
      { $pull: { reservations }, $inc: { __v: 1 } },
      { session },
    );
    return "left";
  });
  if (result === "missing") return NextResponse.json({ message: "Este convite não está na sua lista." }, { status: 404 });
  if (result === "changed") return NextResponse.json({ message: "O evento mudou. Atualize a lista e tente novamente." }, { status: 409 });
  return NextResponse.json({ message: result === "left" ? "Você saiu do evento." : "Convite removido da lista." });
}

export const DELETE = withApiContract({
  method: "DELETE",
  route: "/api/guest/events/[id]",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, leaveEvent);
