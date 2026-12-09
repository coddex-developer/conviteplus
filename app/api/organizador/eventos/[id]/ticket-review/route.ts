import { isSameOriginMutation } from "@/shared/http/route";
import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { checkTicketDraft, validTicketReview, TICKET_REVIEW_VERSION } from "@/lib/ticketing/creation-rules";
import { sellerCredentials } from "@/lib/ticketing/marketplace";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import RSVPDB from "@/models/RSVPDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
const headers = { "Cache-Control": "private, no-store" };
const result = (code: string, status: number) => NextResponse.json({ code }, { status, headers });
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return result("NOT_FOUND", 404);
  if (!isSameOriginMutation(request) || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return result("FORBIDDEN", 403);
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return result("NOT_FOUND", 404);
  const input = validTicketReview(await readSmallJson(request,196608));
  if (!input) return result("INVALID_REVIEW", 400);
  try {
    const scope = await getOrganizerScope(request);
    if (!scope || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) return result("FORBIDDEN", 403);
    const paidReady = (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(await sellerCredentials(scope.organizationId));
    const outcome = await withDbTransaction(async session => {
      const event = await EventDB.findOneAndUpdate({ _id: id, organizationId: scope.organizationId, archivedAt: null, ticketingMode:true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
      if (!event || !await OrganizationMemberDB.exists({organizationId:scope.organizationId,userId:scope.userId,role:"owner",active:true}).session(session)) return "NOT_FOUND";
      if (event.guests?.length || await RSVPDB.exists({ eventId: event._id }).session(session) || await ParticipationRequestDB.exists({ eventId: event._id }).session(session)) return "RSVP_CONFLICT";
      const config = await EventTicketConfigDB.findOne({ eventId: event._id, enabled: false, cancelledAt: null }).session(session);
      if (!config || config.allocated !== 0 || config.updatedAt.getTime() !== input.configUpdatedAt.getTime()) return "REVIEW_CHANGED";
      const lots = await EventTicketLotDB.find({ eventId: event._id, organizationId: scope.organizationId }).select("capacity priceCents startsAt endsAt entryClosesAt status").session(session).lean();
      const invalid = checkTicketDraft(config.capacity, config.registrationClosesAt, lots);
      if (invalid) return invalid;
      if (lots.some((lot: { priceCents: number; status: string }) => lot.status !== "closed" && lot.priceCents > 0) && !paidReady) return "SELLER_NOT_READY";
      const saved = await EventTicketConfigDB.updateOne({ _id: config._id, enabled: false }, { $set: { organizerDisplayName: input.organizerDisplayName, publicRules: input.publicRules, ...(input.publicRulesRich?{publicRulesRich:input.publicRulesRich}:{}), ticketAppearance: input.ticketAppearance, reviewedAt: new Date(), reviewedBy: scope.userId, reviewVersion: TICKET_REVIEW_VERSION } }, { session, runValidators: true });
      if (saved.matchedCount !== 1) return "REVIEW_CHANGED";
      await EventDB.updateOne({ _id: event._id }, { $set: { ticketingMode: true, allowOpenList: false, allowCompanions: false, allowRsvpChanges: false, maxCompanionsPerGuest: null, companionPolicy: "none" } }, { session });
      await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: event._id, action: "ticket.studio.review" }, session);
      return "REVIEW_SAVED";
    });
    return result(outcome, outcome === "REVIEW_SAVED" ? 200 : outcome === "NOT_FOUND" ? 404 : 409);
  } catch { return result("UNAVAILABLE", 503); }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-review", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  unauthorizedStatus: 403,
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 196608 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
