import "server-only";

import { getBillingEntitlements, isEventPublicationActive } from "@/lib/billing";
import { getOrganizerPageEvent, requireOrganizerPage } from "@/lib/organizer-page";
import { mayCheckIn } from "@/lib/ticketing/gate-permission";
import { ticketValue } from "@/lib/ticketing/settings";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { candidateEventNavigation } from "../domain/event-navigation.mjs";

export async function eventHubForOrganizer(eventId: string) {
  const scope = await requireOrganizerPage();
  const event = await getOrganizerPageEvent(eventId);
  const archived = Boolean(event.archivedAt);
  const ticket = event.ticketingMode === true;
  const [owner, ticketingEnabled, gate, billing] = await Promise.all([
    OrganizationMemberDB.exists({ ...scope, role: "owner", active: true }),
    ticket ? ticketValue("TICKETING_EXPERIMENTAL") : Promise.resolve("false"),
    ticket && !archived ? mayCheckIn(eventId, scope) : Promise.resolve(false),
    !ticket && !archived ? getBillingEntitlements(scope.organizationId, event._id) : Promise.resolve(null),
  ]);
  const printing = Boolean(billing && (["active", "cancellation_scheduled"].includes(billing.subscriptionStatus)
    || Boolean(event.billingGrant && await isEventPublicationActive(event))));
  const links = candidateEventNavigation({
    eventId,
    mode: ticket ? "ticket" : "rsvp",
    authorized: true,
    archived,
    capabilities: {
      report: !ticket || ticketingEnabled === "true" && Boolean(owner),
      edit: !archived && (!ticket || ticketingEnabled === "true" && Boolean(owner)),
      guests: !ticket && !archived,
      gifts: !ticket && !archived,
      print: printing,
      communication: !archived,
      broadcast: !archived && (!ticket || ticketingEnabled === "true" && Boolean(owner)),
      templates: !ticket && !archived,
      manageTickets: !archived && ticketingEnabled === "true" && Boolean(owner),
      checkIn: !archived && ticketingEnabled === "true" && gate,
    },
  });
  // Only serializable display data crosses the server/client boundary.
  return { eventId, eventName: event.eventName, archived, ticket, links };
}
