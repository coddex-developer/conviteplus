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
export async function GET(request:NextRequest,context:Context){
 try{const auth=await authorize(request,context);if(!auth)return result({code:"FORBIDDEN"},403);
 const coupons=await TicketCouponDB.find({eventId:auth.id,organizationId:auth.scope.organizationId}).select("code bps maxUses uses expiresAt active").limit(100).lean();
 return result({coupons});}catch{return result({code:"UNAVAILABLE"},503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 try{
 const auth=await authorize(request,context);if(!auth)return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("coupon-admin",String(auth.scope.userId),8))return result({code:"RATE_LIMITED"},429);
 const body=await request.json().catch(()=>null),code=couponCode(body?.code),bps=body?.bps,maxUses=body?.maxUses;
 if(!code||!["create","disable"].includes(body?.action)||body.action==="create"&&(!Number.isSafeInteger(bps)||bps<100||bps>9000||!Number.isSafeInteger(maxUses)||maxUses<1||maxUses>100000))return result({code:"INVALID"},400);
 await TicketCouponDB.init();
 const saved=await withDbTransaction(async session=>{
 if(!await OrganizationMemberDB.exists({organizationId:auth.scope.organizationId,userId:auth.scope.userId,active:true,role:"owner"}).session(session))return false;
 if((await EventDB.updateOne({_id:auth.id,organizationId:auth.scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session})).matchedCount!==1)return false;
 const config=await EventTicketConfigDB.findOne({eventId:auth.id,enabled:true,cancelledAt:null,registrationClosesAt:{$gt:new Date()}}).session(session);if(!config)return false;
 const filter={eventId:auth.id,organizationId:auth.scope.organizationId,code};
 if(body.action==="create"){
  if(await TicketCouponDB.countDocuments({eventId:auth.id}).session(session)>=100||await TicketCouponDB.exists(filter).session(session))return false;
  await TicketCouponDB.create([{...filter,bps,maxUses,expiresAt:config.registrationClosesAt}],{session});
 }else await TicketCouponDB.updateOne(filter,{$set:{active:false}},{session});
 await recordAudit({actorId:auth.scope.userId,organizationId:auth.scope.organizationId,role:"organizer",resourceId:auth.id,action:"ticket.coupon."+body.action},session);
 return true;
 });
 return result({code:saved?"SAVED":"CONFLICT"},saved?200:409);
 }catch{return result({code:"UNAVAILABLE"},503);}
}
