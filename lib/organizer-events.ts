import { publicationGrant, requireEventCapacity } from "@/lib/billing";
import type { Types } from "mongoose";
import { eventSlug } from "@/lib/event-slug";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import type { EventSchema } from "@/lib/event-schema";
import type { InvitationDesign } from "@/lib/invitation-design";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";
import RSVPDB from "@/models/RSVPDB";
import type { z } from "zod";

type OrganizerScope = { userId: Types.ObjectId; organizationId: Types.ObjectId };

export const ORGANIZER_EVENT_FIELDS =
  "organizationId billingGrant guests slug image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList published rsvpDeadline archivedAt";

export class MissingCompanionNoticeError extends Error {}

function validateCompanionNotice(event: {
  allowCompanions?: boolean;
  companionPolicy?: string;
  companionNotice?: string;
}) {
  if (event.allowCompanions && event.companionPolicy === "custom" && !event.companionNotice?.trim()) {
    throw new MissingCompanionNoticeError("Informe o aviso personalizado para acompanhantes.");
  }
}

export async function listOrganizerEvents(
  scope: OrganizerScope,
  { before, archived }: { before?: string; archived: boolean },
) {
  const pageSize = 25;
  const events = await EventDB.find({
    organizationId: scope.organizationId,
    archivedAt: archived ? { $ne: null } : null,
    ...(before ? { _id: { $lt: before } } : {}),
  }).select(ORGANIZER_EVENT_FIELDS).sort({ _id: -1 }).limit(pageSize + 1).lean();

  const page = events.slice(0, pageSize);
  const eventIds = page.map((event) => event._id);
  const attendance = eventIds.length ? await RSVPDB.aggregate<{
    _id: unknown;
    total: number;
    pending: number;
    confirmedPeople: number;
  }>([
    { $match: { eventId: { $in: eventIds } } },
    { $group: {
      _id: "$eventId",
      total: { $sum: 1 },
      pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
      confirmedPeople: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, { $add: [1, "$companionCount"] }, 0] } },
    } },
  ]) : [];
  const stats = new Map(attendance.map((row) => [String(row._id), row]));
  return {
    events: page.map((event) => {
      const row = stats.get(String(event._id));
      const legacy = event.guests?.length ?? 0;
      return {
        ...event,
        stats: {
          total: (row?.total ?? 0) + legacy,
          pending: row?.pending ?? 0,
          confirmedPeople: (row?.confirmedPeople ?? 0) + legacy,
          confirmed: row?.confirmedPeople ?? 0,
          maybe: 0,
          declined: 0,
        },
      };
    }),
    nextCursor: events.length > pageSize ? String(page[page.length - 1]._id) : null,
  };
}

export async function getOrganizerEvent(scope: OrganizerScope, id: string) {
  return EventDB.findOne({ _id: id, organizationId: scope.organizationId })
    .select(`${ORGANIZER_EVENT_FIELDS} invitationDraft invitationPublished`)
    .lean();
}

export async function createOrganizerEvent(
  scope: OrganizerScope,
  fields: Omit<z.infer<typeof EventSchema>, "published">,
  design?: InvitationDesign,
  gifts: { name: string; description: string; quantity: number; url: string; image: string }[] = [],
) {
  validateCompanionNotice(fields);
  return withDbTransaction(async (session) => {
    await requireEventCapacity(scope.organizationId, session);
    const event = new EventDB({
      ...fields,
      organizationId: scope.organizationId,
      published: false,
      emailNotificationsEnabled: false,
      ...(design ? { invitationDraft: design, invitationPublished: design } : {}),
    });
    event.slug = eventSlug(event.eventName, String(event._id));
    await event.save({ session });
    if (gifts.length) {
      await GiftItemDB.insertMany(
        gifts.map((gift, order) => ({ eventId: event._id, ...gift, order })),
        { session },
      );
    }
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: "event.create",
    }, session);
    return EventDB.findOne({ _id: event._id, organizationId: scope.organizationId })
      .select(ORGANIZER_EVENT_FIELDS).session(session).lean();
  });
}

export async function updateOrganizerEvent(
  scope: OrganizerScope,
  id: string,
  fields: Partial<z.infer<typeof EventSchema>>,
  preferredKind?: "monthly" | "package",
) {
  return withDbTransaction(async (session) => {
    const filter = { _id: id, organizationId: scope.organizationId, archivedAt: null };
    const event = await EventDB.findOne(filter).session(session);
    if (!event) return null;

    event.set(fields);
    validateCompanionNotice(event);
    const grant = fields.published === true ? await publicationGrant(scope.organizationId, event._id, session, preferredKind) : undefined;
    const initialDesign = fields.published === true && !event.invitationPublished && event.invitationDraft
      ? { invitationPublished: event.invitationDraft }
      : {};
    const updated = await EventDB.findOneAndUpdate(filter, { $set: { ...fields, ...initialDesign, ...(grant ? { billingGrant: grant } : {}) } }, { session, new: true, runValidators: true })
      .select(ORGANIZER_EVENT_FIELDS).lean();
    if (!updated) return null;
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: "event.update",
    }, session);
    return updated;
  });
}

export async function archiveOrganizerEvent(scope: OrganizerScope, id: string, archived = true) {
  const now = new Date();
  return withDbTransaction(async (session) => {
    const match = { _id: id, organizationId: scope.organizationId };
    const currentState = archived ? null : { $ne: null };
    if (!archived) {
      const archivedEvent = await EventDB.exists({ ...match, archivedAt: currentState }).session(session);
      if (archivedEvent) await requireEventCapacity(scope.organizationId, session);
    }
    const event = await EventDB.findOneAndUpdate(
      { ...match, archivedAt: currentState },
      { $set: { archivedAt: archived ? now : null, published: false } },
      { session, new: true },
    ).select(ORGANIZER_EVENT_FIELDS).lean();
    if (!event) {
      return EventDB.findOne({ ...match, archivedAt: archived ? { $ne: null } : null })
        .select(ORGANIZER_EVENT_FIELDS).session(session).lean();
    }
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: archived ? "event.archive" : "event.restore",
    }, session);
    return event;
  });
}
