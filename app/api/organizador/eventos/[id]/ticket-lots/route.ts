import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import { validateLotDraft } from "@/lib/ticketing/lot-rules";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import { sellerCredentials } from "@/lib/ticketing/marketplace";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "no-store" };
function result(body: object, status = 200) { return NextResponse.json(body, { status, headers }); }
async function authorize(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  await dbConnect();
  const scope = await getOrganizerScope(request);
  if (!scope || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) return null;
  return { eventId: new Types.ObjectId(id), organizationId: scope.organizationId };
}
export async function GET(request: NextRequest, context: Context) {
  const auth = await authorize(request, context);
  if (!auth || !await EventDB.exists({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true })) return result({ code: "NOT_FOUND" }, 404);
  const lots = await EventTicketLotDB.find(auth).select("_id name priceCents capacity allocated startsAt endsAt entryClosesAt status predecessorLotId").sort({ startsAt: 1, _id: 1 }).limit(100).lean();
  return result({ lots });
}
export async function POST(request: NextRequest, context: Context) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return result({ code: "FORBIDDEN" }, 403);
  const auth = await authorize(request, context);
  if (!auth) return result({ code: "NOT_FOUND" }, 404);
  const draft = validateLotDraft(await request.json().catch(() => null));
  if (!draft) return result({ code: "INVALID_LOT" }, 400);
  const paidEnabled = draft.priceCents > 0 && (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(await sellerCredentials(auth.organizationId));
  const created = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event) return null;
    const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).session(session);
    if (!config || config.cancelledAt || draft.endsAt > config.registrationClosesAt) return null;
    if(draft.predecessorLotId&&!await EventTicketLotDB.exists({...auth,_id:draft.predecessorLotId}).session(session))return null;
    const totals = await EventTicketLotDB.aggregate<{ count: number; capacity: number }>([{ $match: auth }, { $group: { _id: null, count: { $sum: 1 }, capacity: { $sum: "$capacity" } } }]).session(session);
    if ((totals[0]?.count ?? 0) >= 100 || (totals[0]?.capacity ?? 0) + draft.capacity > config.capacity) return null;
    const [lot] = await EventTicketLotDB.create([{ ...auth, ...draft, status: config.enabled && event.ticketingMode && (draft.priceCents === 0 || paidEnabled) && (await ticketValue("TICKETING_FREE_ENABLED")) === "true" ? "active" : "draft" }], { session });
    if (!config.enabled) await EventTicketConfigDB.updateOne({ eventId: auth.eventId }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    return String(lot._id);
  });
  return created ? result({ id: created }, 201) : result({ code: "LOT_CONFLICT" }, 409);
}
export async function DELETE(request: NextRequest, context: Context) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return result({ code: "FORBIDDEN" }, 403);
  const auth = await authorize(request, context);
  if (!auth) return result({ code: "NOT_FOUND" }, 404);
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !/^[a-f0-9]{24}$/i.test(body.id)) return result({ code: "INVALID_ID" }, 400);
  const removed = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session });
    if (!event) return false;
    const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId, enabled: false, cancelledAt: null }).session(session);
    if (!config || config.allocated !== 0) return false;
    if(await EventTicketLotDB.exists({...auth,predecessorLotId:body.id}).session(session))return false;
    const deletion = await EventTicketLotDB.deleteOne({ ...auth, _id: body.id, status: "draft" }, { session });
    if (deletion.deletedCount === 1) await EventTicketConfigDB.updateOne({ eventId: auth.eventId }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    return deletion.deletedCount === 1;
  });
  return removed ? result({ removed: true }) : result({ code: "LOT_CONFLICT" }, 409);
}
