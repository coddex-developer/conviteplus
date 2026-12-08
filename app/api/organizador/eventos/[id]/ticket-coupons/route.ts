import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getOrganizerScope} from "@/lib/organizer-auth";
import {isSellerOwner,marketplaceSettings} from "@/lib/ticketing/marketplace";
import {withDbTransaction} from "@/lib/db-transaction";
import {recordAudit} from "@/lib/audit";
import {couponCode} from "@/lib/ticketing/coupon-rules";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketCouponDB from "@/models/TicketCouponDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
type Context={params:Promise<{id:string}>};
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
async function authorize(request:NextRequest,context:Context){
 const settings=await marketplaceSettings();if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))!=="true")return null;
 const {id}=await context.params;if(!/^[a-f0-9]{24}$/i.test(id))return null;
 await dbConnect();const scope=await getOrganizerScope(request);
 return scope&&await isSellerOwner(scope)&&await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null})?{scope,id}:null;
}
async function handleGET(request:NextRequest,context:Context){
 try{const auth=await authorize(request,context);if(!auth)return result({code:"FORBIDDEN"},403);
 const coupons=await TicketCouponDB.find({eventId:auth.id,organizationId:auth.scope.organizationId}).select("code bps maxUses uses expiresAt active").limit(100).lean();
 return result({coupons});}catch{return result({code:"UNAVAILABLE"},503);}
}
async function handlePOST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 try{
 const auth=await authorize(request,context);if(!auth)return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("coupon-admin",String(auth.scope.userId),8))return result({code:"RATE_LIMITED"},429);
 const parsed=z.discriminatedUnion("action",[z.object({action:z.literal("create"),code:z.string().max(32),bps:z.number().int().min(100).max(9000),maxUses:z.number().int().min(1).max(100000)}).strict(),z.object({action:z.literal("disable"),code:z.string().max(32)}).strict()]).safeParse(await readSmallJson(request,1024));
 if(!parsed.success)return result({code:"INVALID"},400);const body=parsed.data,code=couponCode(body.code);if(!code)return result({code:"INVALID"},400);
 await TicketCouponDB.init();
 const saved=await withDbTransaction(async session=>{
 if(!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,active:true,role:"owner"}).session(session))return false;
 if((await EventDB.updateOne({_id:auth.id,organizationId:auth.scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session})).matchedCount!==1)return false;
 const config=await EventTicketConfigDB.findOne({eventId:auth.id,enabled:true,cancelledAt:null,registrationClosesAt:{$gt:new Date()}}).session(session);if(!config)return false;
 const filter={eventId:auth.id,organizationId:auth.scope.organizationId,code};
 if(body.action==="create"){
  if(await TicketCouponDB.countDocuments({eventId:auth.id}).session(session)>=100||await TicketCouponDB.exists(filter).session(session))return false;
  await TicketCouponDB.create([{...filter,bps:body.bps,maxUses:body.maxUses,expiresAt:config.registrationClosesAt}],{session});
 }else await TicketCouponDB.updateOne(filter,{$set:{active:false}},{session});
 await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.id,action:"ticket.coupon."+body.action},session);
 return true;
 });
 return result({code:saved?"SAVED":"CONFLICT"},saved?200:409);
 }catch{return result({code:"UNAVAILABLE"},503);}
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/ticket-coupons", kind: "private",
  async preflight() { const settings = await marketplaceSettings(); return settings && await ticketValue(settings.mode === "test" ? "TICKETING_COUPONS_TEST_ENABLED" : "TICKETING_COUPONS_ENABLED") === "true" ? null : NextResponse.json({ code: "FORBIDDEN" }, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-coupons", kind: "private",
  async preflight() { const settings = await marketplaceSettings(); return settings && await ticketValue(settings.mode === "test" ? "TICKETING_COUPONS_TEST_ENABLED" : "TICKETING_COUPONS_ENABLED") === "true" ? null : NextResponse.json({ code: "FORBIDDEN" }, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 1024 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handlePOST);
