import { withApiContract } from "@/shared/http/contract";
import { ticketValue } from "@/lib/ticketing/settings";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getOrganizerScope} from "@/lib/organizer-auth";
import {isSellerOwner} from "@/lib/ticketing/marketplace";
import {withDbTransaction} from "@/lib/db-transaction";
import {recordAudit} from "@/lib/audit";
import EventDB from "@/models/EventDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
import UserDB from "@/models/UserDB";
const response=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
type Context={params:Promise<{id:string}>};
async function authorize(request:NextRequest,context:Context){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return null;
 const {id}=await context.params;
 if(!/^[a-f0-9]{24}$/i.test(id))return null;
 await dbConnect();const scope=await getOrganizerScope(request);
 if(!scope||!await isSellerOwner(scope)||!await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}))return null;
 return {id,scope};
}
async function handleGET(request:NextRequest,context:Context){
 try{
 const auth=await authorize(request,context);if(!auth)return response({code:"FORBIDDEN"},403);
 const members=await OrganizationMemberDB.find({organizationId:auth.scope.organizationId,role:"manager",active:true}).select("userId").limit(200).lean();
 const grants=await TicketGatePermissionDB.find({eventId:auth.id,organizationId:auth.scope.organizationId,active:true}).select("userId standalone expiresAt").limit(200).lean();
 const users=await UserDB.find({_id:{$in:[...members.map(m=>m.userId),...grants.map(g=>g.userId)]},role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).select("_id login").lean();
 const enabled=new Set(grants.filter(g=>!g.expiresAt||g.expiresAt.getTime()>Date.now()).map(g=>String(g.userId)));
 return response({members:users.map(u=>({id:String(u._id),name:u.login,enabled:enabled.has(String(u._id)),standalone:grants.some(g=>String(g.userId)===String(u._id)&&g.standalone===true)}))});
 }catch{return response({code:"UNAVAILABLE"},503);}
}
async function handlePOST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return response({code:"FORBIDDEN"},403);
 try{
 const auth=await authorize(request,context);if(!auth)return response({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("ticket-team-change",String(auth.scope.userId),10))return response({code:"RATE_LIMITED"},429);
 const parsed=z.union([z.object({userId:z.string().regex(/^[a-f0-9]{24}$/i),enabled:z.boolean()}).strict(),z.object({email:z.string().trim().max(254).email(),enabled:z.literal(true)}).strict()]).safeParse(await readSmallJson(request,512));
 if(!parsed.success)return response({code:"INVALID"},400);
 const body=parsed.data;
 await TicketGatePermissionDB.init();
 const ok=await withDbTransaction(async session=>{
  if(!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,active:true,role:"owner"}).session(session))return false;
  const event=await EventDB.updateOne({_id:auth.id,organizationId:auth.scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session});
  if(event.matchedCount!==1)return false;
  const standalone="email" in body;
  const user=standalone?await UserDB.findOne({login:body.email.toLowerCase(),role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).select("_id").session(session):null;
  const userId=standalone?user?String(user._id):null:body.userId;if(!userId||String(auth.scope.userId)===userId)return false;
  const member=await OrganizationMemberDB.findOne({organizationId:auth.scope.organizationId,userId}).select("role active").session(session);
  if(body.enabled&&(standalone?Boolean(member):!member||member.active!==true||member.role!=="manager"))return false;
  if(body.enabled&&!await UserDB.exists({_id:userId,role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).session(session))return false;
  if(body.enabled&&await TicketGatePermissionDB.countDocuments({eventId:auth.id,organizationId:auth.scope.organizationId,active:true,userId:{$ne:userId},$or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}]}).session(session)>=200)return false;
  await TicketGatePermissionDB.updateOne({eventId:auth.id,organizationId:auth.scope.organizationId,userId},{$set:{active:body.enabled,grantedBy:auth.scope.userId,...(body.enabled?{standalone,expiresAt:new Date(Date.now()+30*24*60*60*1000)}:{expiresAt:null})}},{session,upsert:body.enabled,runValidators:true});
  await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.id,action:body.enabled?"ticket.gate.grant":"ticket.gate.revoke",reason:userId},session);
  return true;
 });
 return response({code:ok?"SAVED":"CONFLICT"},ok?200:409);
 }catch{return response({code:"UNAVAILABLE"},503);}
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/ticket-team", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-team", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 512 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handlePOST);
