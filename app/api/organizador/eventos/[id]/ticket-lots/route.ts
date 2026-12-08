import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import {readSmallJson} from "@/lib/ticketing/request-body";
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
  return { eventId: new Types.ObjectId(id), organizationId: scope.organizationId,actorId:scope.userId };
}
async function handleGET(request: NextRequest, context: Context) {
  const auth = await authorize(request, context);
  if (!auth || !await EventDB.exists({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true })) return result({ code: "NOT_FOUND" }, 404);
  const lots = await EventTicketLotDB.find({eventId:auth.eventId,organizationId:auth.organizationId}).select("_id name description descriptionRich priceCents capacity maxPerBuyer allocated startsAt endsAt entryClosesAt status predecessorLotId").sort({ startsAt: 1, _id: 1 }).limit(100).lean();
  return result({ lots });
}
async function handlePOST(request: NextRequest, context: Context) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return result({ code: "FORBIDDEN" }, 403);
  const auth = await authorize(request, context);
  if (!auth) return result({ code: "NOT_FOUND" }, 404);
  const draft = validateLotDraft(await readSmallJson(request,196608));
  if (!draft) return result({ code: "INVALID_LOT" }, 400);
  const paidEnabled = draft.priceCents > 0 && (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(await sellerCredentials(auth.organizationId));
  const created = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event||!await OrganizationMemberDB.exists({organizationId:auth.organizationId,userId:auth.actorId,role:"owner",active:true}).session(session)) return null;
    const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).session(session);
    if (!config || config.cancelledAt || config.salesClosedAt || draft.endsAt > config.registrationClosesAt || (event.ticketEndsAt&&(draft.endsAt>new Date(event.ticketEndsAt)||Boolean(draft.entryClosesAt&&draft.entryClosesAt>new Date(event.ticketEndsAt))))) return null;
    if(draft.predecessorLotId&&!await EventTicketLotDB.exists({eventId:auth.eventId,organizationId:auth.organizationId,_id:draft.predecessorLotId}).session(session))return null;
    const totals = await EventTicketLotDB.aggregate<{ count: number; capacity: number }>([{ $match: {eventId:auth.eventId,organizationId:auth.organizationId} }, { $group: { _id: null, count: { $sum: 1 }, capacity: { $sum: "$capacity" } } }]).session(session);
    if ((totals[0]?.count ?? 0) >= 100 || (totals[0]?.capacity ?? 0) + draft.capacity > config.capacity) return null;
    const [lot] = await EventTicketLotDB.create([{ eventId:auth.eventId,organizationId:auth.organizationId, ...draft, status: config.enabled && event.ticketingMode && (draft.priceCents===0?(await ticketValue("TICKETING_FREE_ENABLED"))==="true":paidEnabled) ? "active" : "draft" }], { session });
    if (!config.enabled) await EventTicketConfigDB.updateOne({ eventId: auth.eventId }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    return String(lot._id);
  });
  return created ? result({ id: created }, 201) : result({ code: "LOT_CONFLICT" }, 409);
}
async function handleDELETE(request: NextRequest, context: Context) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return result({ code: "FORBIDDEN" }, 403);
  const auth = await authorize(request, context);
  if (!auth) return result({ code: "NOT_FOUND" }, 404);
  const parsed=z.object({id:z.string().regex(/^[a-f0-9]{24}$/i)}).strict().safeParse(await readSmallJson(request,256));
  if(!parsed.success)return result({code:"INVALID_ID"},400);
  const body=parsed.data;
  const removed = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session });
    if (!event||!await OrganizationMemberDB.exists({organizationId:auth.organizationId,userId:auth.actorId,role:"owner",active:true}).session(session)) return false;
    const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId, enabled: false, cancelledAt: null }).session(session);
    if (!config || config.allocated !== 0) return false;
    if(await EventTicketLotDB.exists({eventId:auth.eventId,organizationId:auth.organizationId,predecessorLotId:body.id}).session(session))return false;
    const deletion = await EventTicketLotDB.deleteOne({ eventId:auth.eventId,organizationId:auth.organizationId, _id: body.id, status: "draft" }, { session });
    if (deletion.deletedCount === 1) await EventTicketConfigDB.updateOne({ eventId: auth.eventId }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    return deletion.deletedCount === 1;
  });
  return removed ? result({ removed: true }) : result({ code: "LOT_CONFLICT" }, 409);
}

async function handlePATCH(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return result({code:"FORBIDDEN"},403);
 const auth=await authorize(request,context);if(!auth)return result({code:"NOT_FOUND"},404);
 const raw=await readSmallJson(request,196608);if(!raw||typeof raw!=="object"||Array.isArray(raw))return result({code:"INVALID_LOT"},400);
 const {id,action,...fields}=raw as Record<string,unknown>;
 if(typeof id!=="string"||!/^[a-f0-9]{24}$/i.test(id)||(action!=="edit"&&action!=="close"))return result({code:"INVALID_LOT"},400);
 const draft=action==="edit"?validateLotDraft(fields):null;if(action==="edit"&&!draft)return result({code:"INVALID_LOT"},400);
 const filter={eventId:auth.eventId,organizationId:auth.organizationId};
 const ok=await withDbTransaction(async session=>{
  const event=await EventDB.findOneAndUpdate({_id:auth.eventId,organizationId:auth.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event||!await OrganizationMemberDB.exists({organizationId:auth.organizationId,userId:auth.actorId,role:"owner",active:true}).session(session))return false;
  const config=await EventTicketConfigDB.findOne({eventId:auth.eventId,cancelledAt:null}).session(session);
  const lot=await EventTicketLotDB.findOne({...filter,_id:id}).session(session);if(!config||!lot||lot.status==="closed")return false;
  if(action==="close"){if(Object.keys(fields).length||lot.status!=="active")return false;await EventTicketLotDB.updateOne({...filter,_id:id,status:"active"},{$set:{status:"closed"}},{session});return true;}
  // Only unpublished and unallocated lots can change contractual terms.
  if(!draft||config.enabled||lot.status!=="draft"||lot.allocated||String(draft.predecessorLotId??"")!==String(lot.predecessorLotId??"")||draft.endsAt>config.registrationClosesAt||(event.ticketEndsAt&&(draft.endsAt>new Date(event.ticketEndsAt)||Boolean(draft.entryClosesAt&&draft.entryClosesAt>new Date(event.ticketEndsAt)))))return false;
  const totals=await EventTicketLotDB.aggregate<{capacity:number}>([{$match:{...filter,_id:{$ne:lot._id}}},{$group:{_id:null,capacity:{$sum:"$capacity"}}}]).session(session);
  if((totals[0]?.capacity??0)+draft.capacity>config.capacity)return false;
  const {predecessorLotId,...values}=draft;
  await EventTicketLotDB.updateOne({...filter,_id:id,status:"draft"},{$set:values},{session,runValidators:true});
  await EventTicketConfigDB.updateOne({eventId:auth.eventId},{$set:{reviewedAt:null,reviewedBy:null,reviewVersion:0}},{session});return true;
 });
 return result({saved:ok},ok?200:409);
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/ticket-lots", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : new NextResponse(null, { status: 404 }); },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-lots", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 196608 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos/[id]/ticket-lots", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handleDELETE);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]/ticket-lots", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 196608 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
