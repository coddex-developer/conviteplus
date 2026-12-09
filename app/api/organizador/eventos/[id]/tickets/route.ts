import { setTicketPublicationPaused } from "@/lib/ticketing/publication";
import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { isSameOriginMutation } from "@/shared/http/route";
import { claimEventImages, ImageOwnershipError } from "@/lib/managed-event-images";
import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { recordAudit } from "@/lib/audit";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import RSVPDB from "@/models/RSVPDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { sellerCredentials } from "@/lib/ticketing/marketplace";
import EventTicketLotDB from "@/models/EventTicketLotDB";

async function authorize(request: NextRequest, id: string) {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  await dbConnect();
  const scope = await getOrganizerScope(request);
  if (!scope || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) return null;
  return { scope, eventId: new Types.ObjectId(id) };
}
type Context = { params: Promise<{ id: string }> };
async function handleGET(request: NextRequest, context: Context) {
  const auth = await authorize(request, (await context.params).id);
  if (!auth || !await EventDB.exists({ _id: auth.eventId, organizationId: auth.scope.organizationId, archivedAt: null, ticketingMode: true })) return new NextResponse(null, { status: 404 });
  const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).lean();
  const used = await EventTicketDB.countDocuments({ eventId: auth.eventId, status: "used" });
  return NextResponse.json({ config, used }, { headers: { "Cache-Control": "no-store" } });
}
async function handlePUT(request: NextRequest, context: Context) {
  if (!isSameOriginMutation(request)) return new NextResponse(null, { status: 403 });
  const auth = await authorize(request, (await context.params).id);
  if (!auth) return new NextResponse(null, { status: 404 });
  const parsed=z.object({capacity:z.number().int().min(1).max(100000),maxPerBuyer:z.number().int().min(1).max(10).optional(),registrationClosesAt:z.string().max(40)}).strict().safeParse(await readSmallJson(request,512));
  if(!parsed.success)return NextResponse.json({code:"INVALID_CONFIG"},{status:400});
  const {capacity,maxPerBuyer}=parsed.data,closes=new Date(parsed.data.registrationClosesAt);
  if(!Number.isFinite(closes.getTime())||closes.getTime()<=Date.now())return NextResponse.json({code:"INVALID_CONFIG"},{status:400});
  const result = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.scope.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event || (event.ticketEndsAt && closes.getTime()>new Date(event.ticketEndsAt).getTime()) || (event.rsvpDeadline && closes > event.rsvpDeadline)) return null;
    if (!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,role:"owner",active:true}).session(session)) return null;
    const existing = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).session(session);
    const rawLimit=Number((await ticketValue("TICKETING_MAX_CAPACITY"))||10000);
    const limit=Number.isSafeInteger(rawLimit)&&rawLimit>=1&&rawLimit<=100000?rawLimit:0;
    if (existing?.cancelledAt || existing?.salesClosedAt || capacity>Math.max(limit,existing?.capacity??0)) return null;
    if (existing && capacity < existing.allocated) return null;
    const lotTotals = await EventTicketLotDB.aggregate<{ capacity: number; lastEnd: Date }>([{ $match: { eventId: auth.eventId, organizationId: auth.scope.organizationId } }, { $group: { _id: null, capacity: { $sum: "$capacity" }, lastEnd: { $max: "$endsAt" } } }]).session(session);
    if (lotTotals[0] && (capacity < lotTotals[0].capacity || closes < lotTotals[0].lastEnd)) return null;
    if (event.guests?.length || await RSVPDB.exists({ eventId: auth.eventId }).session(session)) return null;
    // Keep the existing enabled status; activation is a separate, explicit action.
    return EventTicketConfigDB.findOneAndUpdate({ eventId: auth.eventId }, { $set: { capacity, ...(maxPerBuyer!==undefined?{maxPerBuyer}:{}), registrationClosesAt: closes, ...(existing?.enabled ? {} : { reviewedAt: null, reviewedBy: null, reviewVersion: 0 }) }, $setOnInsert: { allocated: 0, enabled: false } }, { upsert: true, new: true, session, runValidators: true });
  });
  if (!result) return NextResponse.json({ code: "CONFIG_CONFLICT" }, { status: 409 });
  return NextResponse.json({ config: result }, { headers: { "Cache-Control": "no-store" } });
}

async function handlePOST(request: NextRequest, context: Context) {
  const freeEnabled=(await ticketValue("TICKETING_FREE_ENABLED"))==="true";
  if (!isSameOriginMutation(request)) return new NextResponse(null, { status: 403 });
  const auth = await authorize(request, (await context.params).id);
  if (!auth) return new NextResponse(null, { status: 404 });
  const parsed=z.object({action:z.enum(["close_sales","enable","unpublish","republish"]),image:z.string().max(2048).url().refine(value=>{try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="res.cloudinary.com"&&!u.username&&!u.password&&u.pathname.includes("/image/upload/");}catch{return false;}}).optional()}).strict().safeParse(await readSmallJson(request,4096));
  if(!parsed.success)return new NextResponse(null,{status:400});
  const body=parsed.data;
  if (body.action === "unpublish" || body.action === "republish") {
    if (body.image) return new NextResponse(null, { status: 400 });
    const paused = body.action === "unpublish";
    const saved = await setTicketPublicationPaused(auth.eventId, auth.scope, paused);
    return NextResponse.json({ code: saved ? "SAVED" : "PUBLICATION_CONFLICT", ...(saved ? { paused } : {}) }, { status: saved ? 200 : 409, headers: { "Cache-Control": "no-store" } });
  }
  if(body.action==="close_sales"){
    if(body.image)return new NextResponse(null,{status:400});
    const closed=await withDbTransaction(async session=>{
      const event=await EventDB.updateOne({_id:auth.eventId,organizationId:auth.scope.organizationId,ticketingMode:true,archivedAt:null,published:true},{$inc:{guestQuotaGuard:1}},{session});
      if(event.matchedCount!==1||!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,role:"owner",active:true}).session(session))return false;
      const config=await EventTicketConfigDB.findOne({eventId:auth.eventId,enabled:true,cancelledAt:null}).session(session);
      if(!config)return false;if(config.salesClosedAt)return true;
      const now=new Date();await EventTicketConfigDB.updateOne({_id:config._id},{$set:{salesClosedAt:now,registrationClosesAt:new Date(Math.min(now.getTime(),config.registrationClosesAt.getTime()))}},{session});
      await EventTicketLotDB.updateMany({eventId:auth.eventId,organizationId:auth.scope.organizationId,status:{$in:["active","draft"]}},{$set:{status:"closed"}},{session});
      await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.eventId,action:"ticket.event.close_sales"},session);return true;
    });return NextResponse.json({closed},{status:closed?200:409,headers:{"Cache-Control":"no-store"}});
  }
  if (body?.action !== "enable") return new NextResponse(null, { status: 400 });
  const paidEnabled = (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(await sellerCredentials(auth.scope.organizationId));
  const result = await withDbTransaction(async session => {
    const now = new Date();
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.scope.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { new: true, session });
    if (!event || (event.localCoverPending&&!body.image) || (body.image&&(!event.localCoverPending||event.published)) || !event.eventName || !event.dateOfEvent || !event.timeOfEvent || !event.addressOfEvent || !event.city || !event.state || !await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,role:"owner",active:true}).session(session) || event.guests?.length || await RSVPDB.exists({ eventId: auth.eventId }).session(session) || await ParticipationRequestDB.exists({ eventId: auth.eventId }).session(session)) return false;
    const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId, registrationClosesAt: { $gt: now } }).session(session);
    if (!config || config.cancelledAt || config.salesClosedAt || (!config.enabled && (!config.reviewedAt || config.reviewVersion !== 1)) || (event.ticketEndsAt && config.registrationClosesAt.getTime()>new Date(event.ticketEndsAt).getTime()) || (event.rsvpDeadline && config.registrationClosesAt > event.rsvpDeadline)) return false;
    const liveLots = await EventTicketLotDB.find({ eventId: auth.eventId, organizationId: auth.scope.organizationId, status: { $in: ["draft","active"] }, endsAt: { $gt: now } }).select("capacity priceCents endsAt").session(session).lean();
    if (!liveLots.length || liveLots.reduce((sum: number, lot: { capacity: number }) => sum + lot.capacity, 0) > config.capacity || liveLots.some((lot: { priceCents: number; endsAt: Date }) => (lot.priceCents>0?!paidEnabled:!freeEnabled) || lot.endsAt > config.registrationClosesAt)) return false;
    const filter = { eventId: auth.eventId, organizationId: auth.scope.organizationId, status: "draft", endsAt: { $gt: now } };
    if (!await EventTicketLotDB.exists({ ...filter, status: { $in: ["draft", "active"] } }).session(session)) return false;
    if (body.image) await claimEventImages({ image: body.image }, { type: "organization", id: String(auth.scope.organizationId) }, String(auth.eventId), session);
    await EventDB.updateOne({ _id: auth.eventId,organizationId:auth.scope.organizationId,ticketingMode:true }, { $set: { published:true, allowOpenList: false,...(body.image?{image:body.image,localCoverPending:false}:{}) } }, { session });
    await EventTicketConfigDB.updateOne({ eventId: auth.eventId }, { $set: { enabled: true } }, { session });
    await EventTicketLotDB.updateMany(filter, { $set: { status: "active" } }, { session });
    if (!config.enabled || !event.published) await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.eventId,action:"ticket.event.publish_free"},session);
    return true;
  }).catch(error => { if (error instanceof ImageOwnershipError) return null; throw error; });
  if (result === null) return NextResponse.json({ message: "A imagem não está disponível para esta conta." }, { status: 403 });
  return NextResponse.json({ enabled: result }, { status: result ? 200 : 409, headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/tickets", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request, context) { return await authorizeOrganizerEventRoute(request, context) ?? new NextResponse(null, { status: 404 }); },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PUT = withApiContract({
  method: "PUT", route: "/api/organizador/eventos/[id]/tickets", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request, context) { return await authorizeOrganizerEventRoute(request, context) ?? new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 512 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePUT);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/tickets", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  async authorize(request, context) { return await authorizeOrganizerEventRoute(request, context) ?? new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
