import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import { isEventPublicationActive } from "@/lib/billing";

// Never redirect traditional invitations, unpublished events or disabled ticketing.
export async function publicTicketDestination(id: string): Promise<string | null> {
  if (process.env.TICKETING_EXPERIMENTAL !== "true" || process.env.TICKETING_FREE_ENABLED !== "true" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  await dbConnect();
  const event = await EventDB.findOne({ _id: id, published: true, archivedAt: null, ticketingMode: true })
    .select("organizationId billingGrant published").lean();
  if (!event || !await isEventPublicationActive(event)) return null;
  const config = await EventTicketConfigDB.findOne({ eventId: id }).select("enabled cancelledAt").lean();
  return config && (config.enabled || config.cancelledAt) ? "/ingressos/" + encodeURIComponent(id) : null;
}
