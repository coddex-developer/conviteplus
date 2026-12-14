import type { Types } from "mongoose";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { requireGuestCapacity } from "@/lib/billing";
import type { GuestStatus } from "@/lib/event-management-types";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import GiftItemDB from "@/models/GiftItemDB";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

type Scope = { userId: Types.ObjectId; organizationId: Types.ObjectId };
type GuestInput = { name: string; phone: string | null; status: GuestStatus; companionCount?: number; childCompanionCount?: number; assistedChannel?: "phone" | "whatsapp" | "person" | "other" | null; assistedNote?: string; answers?: Record<string,string> };
export class AssistedGuestError extends Error {}

function scopeFilter(scope: Scope, id: string) {
  return { _id: id, organizationId: scope.organizationId };
}

export async function organizerGuestPage(scope: Scope, id: string, before?: string) {
  const event = await EventDB.findOne(scopeFilter(scope, id)).select("eventName archivedAt guests invitationDraft invitationPublished").lean();
  if (!event) return null;
  const pageSize = 30;
  const filter = { eventId: event._id, ...(before ? { _id: { $lt: before } } : {}) };
  const [rows, total] = await Promise.all([
    RSVPDB.find(filter).select("name phone status companionCount childCompanionCount accountId answers").sort({ _id: -1 }).limit(pageSize + 1).lean(),
    RSVPDB.countDocuments({ eventId: event._id }),
  ]);
  const page = rows.slice(0, pageSize);
  const legacy: string[] = event.guests ?? [];
  return {
    eventName: event.eventName,
    archived: Boolean(event.archivedAt),
    guests: page.map((row) => ({
      id: String(row._id),
      name: row.name,
      phone: row.phone ?? "",
      status: row.status as GuestStatus,
      companionCount: row.companionCount ?? 0,
      childCompanionCount: row.childCompanionCount ?? 0,
      linked: Boolean(row.accountId),
      answers: row.answers instanceof Map ? Object.fromEntries(row.answers) : row.answers ?? {},
    })),
    total: total + legacy.length,
    legacy: before ? [] : legacy,
    nextCursor: rows.length > pageSize ? String(page[page.length - 1]._id) : null,
    questions: invitationDesignForClient(event.invitationPublished ?? event.invitationDraft)?.questions ?? [],
  };
}

export async function saveOrganizerGuest(scope: Scope, eventId: string, guest: GuestInput, guestId?: string) {
  return withDbTransaction(async (session) => {
    const event = await EventDB.findOne({ ...scopeFilter(scope, eventId), archivedAt: null, ticketingMode: { $ne: true } }).select("allowCompanions maxCompanionsPerGuest invitationPublished invitationDraft").session(session);
    if (!event) return null;

    const row = guestId
      ? await RSVPDB.findOne({ _id: guestId, eventId: event._id }).session(session)
      : new RSVPDB({ eventId: event._id, companionCount: 0 });
    if (!row) return null;
    row.name = guest.name;
    row.phone = guest.phone;
    if (!row.accountId) {
      row.status = guest.status;
      if (guest.status !== "confirmed") { row.companionCount = 0; row.childCompanionCount = 0; }
      else {
        const count = guest.companionCount ?? row.companionCount ?? 0;
        const children = guest.childCompanionCount ?? Math.min(row.childCompanionCount ?? 0, count);
        if ((!event.allowCompanions && count > 0) || (event.maxCompanionsPerGuest != null && count > event.maxCompanionsPerGuest) || children > count) throw new AssistedGuestError("Confira os limites de acompanhantes deste evento.");
        row.companionCount = count;
        row.childCompanionCount = children;
      }
      if (guest.status === "pending") {
        row.assistedChannel = null;
        row.assistedAt = null;
      } else if (guest.assistedChannel) {
        row.assistedChannel = guest.assistedChannel;
        row.assistedAt = new Date();
      }
      if (guest.assistedNote !== undefined) row.assistedNote = guest.assistedNote;
      if (guest.answers !== undefined) {
        const questions = invitationDesignForClient(event.invitationPublished ?? event.invitationDraft)?.questions ?? [];
        const answers: Record<string,string> = {};
        for (const question of questions) {
          const answer = guest.answers[question.id]?.trim();
          if (!answer) continue;
          if (question.type === "choice" && !question.options.includes(answer)) throw new AssistedGuestError("Escolha uma resposta válida para: " + question.prompt);
          answers[question.id] = answer;
        }
        row.answers = answers;
      }
    }
    await requireGuestCapacity(event._id, session, row.status === "declined" ? 0 : 1 + (row.status === "confirmed" ? row.companionCount ?? 0 : 0), row._id);
    await row.save({ session });
    await recordAudit({
      actorId: scope.userId, role: "organizer", organizationId: scope.organizationId,
      resourceId: row._id, action: guestId ? "event.guest_update" : "event.guest_create",
    }, session);
    return { id: String(row._id) };
  });
}

export async function setOrganizerGuestArrival(scope: Scope, eventId: string, guestId: string, arrived: boolean) {
  return withDbTransaction(async session => {
    const event = await EventDB.exists({ ...scopeFilter(scope, eventId), archivedAt: null, ticketingMode: { $ne: true } }).session(session);
    if (!event) return null;
    await requireGuestCapacity(event._id, session, 0);
    const row = await RSVPDB.findOne({ _id: guestId, eventId: event._id }).session(session);
    if (!row || (arrived && row.status !== "confirmed")) return null;
    if (Boolean(row.checkedInAt) !== arrived) {
      row.checkedInAt = arrived ? new Date() : null;
      await row.save({ session });
      await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: row._id, action: arrived ? "event.guest_arrived" : "event.guest_arrival_undo" }, session);
    }
    return { checkedInAt: row.checkedInAt?.toISOString() ?? null };
  });
}

export async function removeOrganizerGuest(scope: Scope, eventId: string, guestId: string) {
  return withDbTransaction(async (session) => {
    const event = await EventDB.exists({ ...scopeFilter(scope, eventId), archivedAt: null }).session(session);
    if (!event) return false;
    const row = await RSVPDB.findOneAndDelete({ _id: guestId, eventId: event._id }, { session });
    if (!row) return false;
    await IndividualInvitationDB.deleteMany({ eventId: event._id, guestId: row._id }, { session });
    await GiftItemDB.updateMany({ eventId: event._id, "reservations.guestId": row._id }, { $pull: { reservations: { guestId: row._id, accountId: null } } }, { session });
    await GiftItemDB.updateMany({ eventId: event._id, "receivedFrom.guestId": row._id }, { $pull: { receivedFrom: { guestId: row._id, accountId: null } } }, { session });
    if (row.accountId) {
      await ParticipationRequestDB.updateMany(
        { eventId: event._id, accountId: row.accountId, status: "approved" },
        { $set: { status: "rejected", guestReadAt: null, guestDismissedAt: null } },
        { session },
      );
      flushNotificationDeliveriesSoon({ guestAccountId: String(row.accountId) });
    }
    await recordAudit({
      actorId: scope.userId, role: "organizer", organizationId: scope.organizationId,
      resourceId: row._id, action: "event.guest_remove",
    }, session);
    return true;
  });
}

export async function organizerConfirmations(scope: Scope, id: string) {
  const event = await EventDB.findOne(scopeFilter(scope, id)).select("eventName archivedAt guests").lean();
  if (!event) return null;
  const [counts, requests] = await Promise.all([
    RSVPDB.aggregate<{ _id: GuestStatus; total: number }>([
      { $match: { eventId: event._id } },
      { $group: { _id: "$status", total: { $sum: 1 } } },
    ]),
    ParticipationRequestDB.find({ eventId: event._id, status: "pending" })
      .select("guestName createdAt").sort({ createdAt: 1, _id: 1 }).limit(50).lean(),
  ]);
  const totals: Record<GuestStatus, number> = { confirmed: event.guests?.length ?? 0, maybe: 0, declined: 0, pending: 0 };
  for (const count of counts) totals[count._id] += count.total;
  return {
    eventName: event.eventName, archived: Boolean(event.archivedAt), totals,
    requests: requests.map((row) => ({ id: String(row._id), name: row.guestName, date: row.createdAt.toISOString() })),
  };
}

export async function decideOrganizerRequest(
  scope: Scope, eventId: string, requestId: string, decision: "approved" | "rejected",
) {
  return withDbTransaction(async (session) => {
    const event = await EventDB.findOne({ ...scopeFilter(scope, eventId), archivedAt: null }).select("rsvpDeadline").session(session);
    if (!event) return "missing" as const;
    if (decision === "approved" && event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) return "closed" as const;

    const request = await ParticipationRequestDB.findOne({ _id: requestId, eventId: event._id }).session(session);
    if (!request) return "missing" as const;
    if (request.status !== "pending") return "reviewed" as const;

    if (decision === "approved") {
      if (!request.accountId && !request.phone) return "unlinked" as const;
      const identity = request.accountId
        ? { accountId: request.accountId }
        : { accountId: null, phone: request.phone };
      if (!(await RSVPDB.exists({ eventId: event._id, ...identity }).session(session))) {
        await requireGuestCapacity(event._id, session, 1);
      }
      await RSVPDB.updateOne(
        { eventId: event._id, ...identity },
        { $setOnInsert: {
          name: request.guestName || "Convidado",
          ...(request.accountId ? { phone: request.phone ?? null } : {}),
          status: "pending",
          companionCount: 0,
        } },
        { session, upsert: true, runValidators: true },
      );
    }

    request.status = decision;
    request.adminReadAt = new Date();
    request.guestReadAt = null;
    request.guestDismissedAt = null;
    await request.save({ session });
    if (request.accountId) flushNotificationDeliveriesSoon({ guestAccountId: String(request.accountId) });
    await recordAudit({
      actorId: scope.userId, role: "organizer", organizationId: scope.organizationId,
      resourceId: request._id, action: decision === "approved" ? "event.request_approve" : "event.request_reject",
    }, session);
    return "ok" as const;
  });
}
