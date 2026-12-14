import "server-only";
import type { Types } from "mongoose";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import type { GuestStatus } from "@/lib/event-management-types";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { literalSearch } from "../domain/organizer-list-query";

export async function organizerGuestDirectory(scope: { organizationId: Types.ObjectId }, id: string, raw: { antes?: string; q?: string; estado?: string }) {
  const event = await EventDB.findOne({ _id: id, organizationId: scope.organizationId }).select("eventName archivedAt guests invitationDraft invitationPublished ticketingMode allowCompanions maxCompanionsPerGuest").lean();
  if (!event || event.ticketingMode) return null;
  const before = typeof raw.antes === "string" && /^[a-f0-9]{24}$/i.test(raw.antes) ? raw.antes : undefined;
  const q = typeof raw.q === "string" ? raw.q.trim().slice(0, 100) : "";
  const status = typeof raw.estado === "string" && ["pending", "confirmed", "maybe", "declined"].includes(raw.estado) ? raw.estado : "";
  const filter = { eventId: event._id, ...(status ? { status } : {}), ...(q ? { name: { $regex: literalSearch(q), $options: "i" } } : {}) };
  const [rows, total] = await Promise.all([
    RSVPDB.find({ ...filter, ...(before ? { _id: { $lt: before } } : {}) }).select("name phone status companionCount childCompanionCount accountId answers assistedChannel assistedAt assistedNote guestResponseAt checkedInAt").sort({ _id: -1 }).limit(31).lean(),
    RSVPDB.countDocuments(filter),
  ]);
  const page = rows.slice(0, 30);
  const legacy: string[] = (event.guests ?? []).filter((name: string) => (!status || status === "confirmed") && (!q || name.toLocaleLowerCase("pt-BR").includes(q.toLocaleLowerCase("pt-BR"))));
  return { eventName: event.eventName, archived: Boolean(event.archivedAt), q, status, before,
    guests: page.map(row => ({ id: String(row._id), name: row.name, phone: row.phone ?? "", status: row.status as GuestStatus, companionCount: row.companionCount ?? 0, childCompanionCount: row.childCompanionCount ?? 0, linked: Boolean(row.accountId), assistedChannel: row.assistedChannel ?? null, assistedAt: row.assistedAt instanceof Date ? row.assistedAt.toISOString() : null, assistedNote: row.assistedNote ?? "", respondedOnline: Boolean(row.guestResponseAt), checkedInAt: row.checkedInAt instanceof Date ? row.checkedInAt.toISOString() : null, answers: row.answers instanceof Map ? Object.fromEntries(row.answers) : row.answers ?? {} })),
    total: total + legacy.length, legacy: before ? [] : legacy, nextCursor: rows.length > 30 ? String(page.at(-1)!._id) : null,
    allowCompanions: event.allowCompanions === true, maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
    questions: invitationDesignForClient(event.invitationPublished ?? event.invitationDraft)?.questions ?? [],
  };
}
