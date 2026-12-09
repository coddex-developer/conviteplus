import "server-only";
import { Types } from "mongoose";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { blockedTicketDraftIds } from "./ticket-draft-deletion";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import EventTicketDB from "@/models/EventTicketDB";
import { ORGANIZER_EVENT_FIELDS } from "@/lib/organizer-events";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE } from "@/lib/timezone";
import { requestTimeMs } from "@/lib/server-request-time";
import { literalSearch, organizerEventsPageSize, organizerPageNumber, type OrganizerListQuery } from "../domain/organizer-list-query";

type Scope = { organizationId: Types.ObjectId };
type EventRow = { _id: unknown; guests?: string[]; ticketingMode?: boolean; [key: string]: unknown };

async function withAttendance<T extends EventRow>(events: T[]) {
  const ids = events.map(event => event._id);
  if (!ids.length) return [];
  const [responses, tickets] = await Promise.all([
    RSVPDB.aggregate<{ _id: unknown; total: number; pending: number; confirmedPeople: number }>([
      { $match: { eventId: { $in: ids } } },
      { $group: { _id: "$eventId", total: { $sum: 1 }, pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } }, confirmedPeople: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, { $add: [1, { $ifNull: ["$companionCount", 0] }] }, 0] } } } },
    ]),
    EventTicketDB.aggregate<{ _id: unknown; total: number; pending: number; confirmedPeople: number }>([
      { $match: { eventId: { $in: ids }, status: { $ne: "cancelled" } } },
      { $group: { _id: "$eventId", total: { $sum: 1 }, pending: { $sum: { $cond: [{ $eq: ["$status", "reserved"] }, 1, 0] } }, confirmedPeople: { $sum: { $cond: [{ $in: ["$status", ["issued", "used"]] }, 1, 0] } } } },
    ]),
  ]);
  return events.map(event => {
    const row = (event.ticketingMode ? tickets : responses).find(item => String(item._id) === String(event._id));
    const legacy = event.ticketingMode ? 0 : event.guests?.length ?? 0;
    return { _id: String(event._id), eventName: String(event.eventName ?? ""), dateOfEvent: String(event.dateOfEvent ?? ""), timeOfEvent: String(event.timeOfEvent ?? ""), addressOfEvent: String(event.addressOfEvent ?? ""), city: String(event.city ?? ""), state: String(event.state ?? ""), image: String(event.image ?? ""), published: event.published !== false, ticketingMode: event.ticketingMode === true, archivedAt: event.archivedAt instanceof Date ? event.archivedAt : null, stats: { total: (row?.total ?? 0) + legacy, pending: row?.pending ?? 0, confirmedPeople: (row?.confirmedPeople ?? 0) + legacy } };
  });
}

/** Search is applied to the scoped database query, before the page boundary. */
export async function organizerEventsPage(scope: Scope & { userId: Types.ObjectId }, query: OrganizerListQuery) {
  const today = dateStringInTimeZone(DEFAULT_TIME_ZONE, new Date(await requestTimeMs()));
  const filter = {
    organizationId: scope.organizationId,
    archivedAt: query.archived ? { $ne: null } : null,
    ...(query.etapa === "rascunhos" ? { published: false } : query.etapa === "proximos" ? { dateOfEvent: { $gte: today } } : query.etapa === "anteriores" ? { dateOfEvent: { $lt: today } } : {}),
    ...(query.modalidade === "ingressos" ? { ticketingMode: true } : query.modalidade === "convite" ? { ticketingMode: { $ne: true } } : {}),
    ...(query.q ? { $or: ["eventName", "addressOfEvent", "city", "state"].map(field => ({ [field]: { $regex: literalSearch(query.q), $options: "i" } })) } : {}),
  };
  const total = await EventDB.countDocuments(filter);
  // Compatibility with old cursor URLs; new navigation uses numbered pages.
  const preceding = !query.page && query.before ? await EventDB.countDocuments({ ...filter, _id: { $gte: query.before } }) : null;
  const page = organizerPageNumber(query.page ?? (preceding === null ? 1 : Math.floor(preceding / organizerEventsPageSize) + 1), total);
  const rows = await EventDB.find(filter).select(ORGANIZER_EVENT_FIELDS).sort({ _id: -1 }).skip((page - 1) * organizerEventsPageSize).limit(organizerEventsPageSize).lean();
  const events = await withAttendance(rows);
  const drafts = events.filter(event => event.ticketingMode && event.published === false);
  const owner = drafts.length > 0 && await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true });
  const blocked = owner ? await blockedTicketDraftIds(drafts.map(event => new Types.ObjectId(event._id))) : new Set<string>();
  return { events: events.map(event => ({ ...event, canDeleteTicketDraft: Boolean(owner && event.ticketingMode && event.published === false && !blocked.has(event._id)) })), total, page, pageSize: organizerEventsPageSize };
}

export async function upcomingOrganizerEvents(scope: Scope) {
  const now = new Date(await requestTimeMs()), today = dateStringInTimeZone(DEFAULT_TIME_ZONE, now);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: DEFAULT_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const rows = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null, published: { $ne: false },
    $or: [{ dateOfEvent: { $gt: today } }, { dateOfEvent: today, timeOfEvent: { $gte: time } }],
  }).select(ORGANIZER_EVENT_FIELDS).sort({ dateOfEvent: 1, timeOfEvent: 1, _id: 1 }).limit(6).lean();
  return withAttendance(rows);
}
