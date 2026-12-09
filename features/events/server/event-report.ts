import "server-only";
import { notFound } from "next/navigation";
import { getOrganizerPageEvent, requireOrganizerPage } from "@/lib/organizer-page";
import { getEffectivePublicationStatus } from "@/lib/event-publication-status";
import { requestTimeMs } from "@/lib/server-request-time";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import { getBillingEntitlements } from "@/lib/billing";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { ticketValue } from "@/lib/ticketing/settings";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import RSVPDB from "@/models/RSVPDB";

export async function organizerEventReport(id: string) {
  const scope = await requireOrganizerPage(), event = await getOrganizerPageEvent(id), now = await requestTimeMs();
  const ticket = event.ticketingMode === true;
  if (ticket && (await ticketValue("TICKETING_EXPERIMENTAL") !== "true" || !await OrganizationMemberDB.exists({ ...scope, active: true, role: "owner" }))) notFound();
  const endAt = event.ticketEndsAt ? new Date(event.ticketEndsAt).getTime() : parseEventDateTime(event.dateOfEvent, event.timeOfEvent)?.getTime();
  const ended = typeof endAt === "number" && endAt <= now;
  const config = ticket ? await EventTicketConfigDB.findOne({ eventId: event._id }).select("enabled reviewedAt salesClosedAt cancelledAt publicationPausedAt").lean() : null;
  const rows = ticket
    ? await EventTicketDB.aggregate<{ _id: string; count: number; companions: number }>([{ $match: { eventId: event._id } }, { $group: { _id: "$status", count: { $sum: 1 }, companions: { $sum: 0 } } }])
    : await RSVPDB.aggregate<{ _id: string; count: number; companions: number }>([{ $match: { eventId: event._id } }, { $group: { _id: "$status", count: { $sum: 1 }, companions: { $sum: { $ifNull: ["$companionCount", 0] } } } }]);
  const counts = Object.fromEntries(rows.map(row => [row._id, row.count])) as Record<string, number>;
  const legacy = ticket ? 0 : event.guests?.length ?? 0;
  if (!ticket) counts.confirmed = (counts.confirmed ?? 0) + legacy;
  const companions = ticket ? 0 : rows.find(row => row._id === "confirmed")?.companions ?? 0;
  const billing = !ticket ? await getBillingEntitlements(scope.organizationId, event._id) : null;
  const design = billing && ["active", "cancellation_scheduled"].includes(billing.subscriptionStatus) ? invitationDesignForClient(event.invitationPublished ?? event.invitationDraft) : undefined;
  return {
    id, eventName: event.eventName, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, ticket, ended, archived: Boolean(event.archivedAt), counts, companions,
    total: rows.reduce((sum, row) => sum + row.count, legacy), minDate: dateStringInTimeZone(DEFAULT_TIME_ZONE, new Date(now)), templateDesign: design ?? undefined,
    journey: { id, ticket, ended, archived: Boolean(event.archivedAt), publication: config?.publicationPausedAt ? "paused" as const : await getEffectivePublicationStatus(event), detailsReady: Boolean(event.dateOfEvent && event.timeOfEvent && event.addressOfEvent && event.city && event.state), coverReady: Boolean(event.image && !event.localCoverPending), ticketsEnabled: Boolean(config?.enabled), reviewed: Boolean(config?.reviewedAt), salesClosed: Boolean(config?.salesClosedAt), cancelled: Boolean(config?.cancelledAt) },
  };
}
