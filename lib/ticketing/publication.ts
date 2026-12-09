import type { Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";

/** Pause discovery and new reservations without revoking issued tickets or changing sales rules. */
export async function setTicketPublicationPaused(eventId: Types.ObjectId, scope: { organizationId: Types.ObjectId; userId: Types.ObjectId }, paused: boolean) {
  return withDbTransaction(async session => {
    if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }).session(session)) return false;
    // This is the same serialization point used by issuance, checkout, waitlist and cancellation.
    const event = await EventDB.updateOne({ _id: eventId, organizationId: scope.organizationId, ticketingMode: true, archivedAt: null, published: true }, { $inc: { guestQuotaGuard: 1 } }, { session });
    if (event.matchedCount !== 1) return false;
    const config = await EventTicketConfigDB.findOne({ eventId, enabled: true, cancelledAt: null }).select("publicationPausedAt").session(session);
    if (!config) return false;
    if (Boolean(config.publicationPausedAt) === paused) return true;
    await EventTicketConfigDB.updateOne({ _id: config._id }, { $set: { publicationPausedAt: paused ? new Date() : null } }, { session });
    await recordAudit({ actorId: scope.userId, organizationId: scope.organizationId, role: "organizer", resourceId: eventId, action: paused ? "ticket.event.unpublish" : "ticket.event.republish" }, session);
    return true;
  });
}
