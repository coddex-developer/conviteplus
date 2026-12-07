import { ticketValue } from "@/lib/ticketing/settings";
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
export async function GET(request:NextRequest,context:Context){
 try{
 const auth=await authorize(request,context);if(!auth)return response({code:"FORBIDDEN"},403);
 const members=await OrganizationMemberDB.find({organizationId:auth.scope.organizationId,role:"manager",active:true}).select("userId").limit(200).lean();
 const users=await UserDB.find({_id:{$in:members.map(m=>m.userId)},role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).select("_id login").lean();
 const grants=await TicketGatePermissionDB.find({eventId:auth.id,organizationId:auth.scope.organizationId,active:true}).select("userId").lean();
 const enabled=new Set(grants.map(g=>String(g.userId)));
 return response({members:users.map(u=>({id:String(u._id),name:u.login,enabled:enabled.has(String(u._id))}))});
 }catch{return response({code:"UNAVAILABLE"},503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return response({code:"FORBIDDEN"},403);
 try{
 const auth=await authorize(request,context);if(!auth)return response({code:"FORBIDDEN"},403);
 const body=await request.json().catch(()=>null);
 if(!body||Object.keys(body).length!==2||typeof body.userId!=="string"||!/^[a-f0-9]{24}$/i.test(body.userId)||typeof body.enabled!=="boolean")return response({code:"INVALID"},400);
 await TicketGatePermissionDB.init();
 const ok=await withDbTransaction(async session=>{
  if(!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,active:true,role:"owner"}).session(session))return false;
  const event=await EventDB.updateOne({_id:auth.id,organizationId:auth.scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session});
  if(event.matchedCount!==1)return false;
  if(body.enabled&&(!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:body.userId,active:true,role:"manager"}).session(session)||!await UserDB.exists({_id:body.userId,role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).session(session)))return false;
  await TicketGatePermissionDB.updateOne({eventId:auth.id,organizationId:auth.scope.organizationId,userId:body.userId},{$set:{active:body.enabled,grantedBy:auth.scope.userId}},{session,upsert:body.enabled,runValidators:true});
  await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.id,action:body.enabled?"ticket.gate.grant":"ticket.gate.revoke",reason:body.userId},session);
  return true;
 });
 return response({code:ok?"SAVED":"CONFLICT"},ok?200:409);
 }catch{return response({code:"UNAVAILABLE"},503);}
}
