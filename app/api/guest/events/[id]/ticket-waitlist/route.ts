import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {withDbTransaction} from "@/lib/db-transaction";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {holderFilter} from "@/lib/ticketing/holder";
import {sequenceOpen,type SequenceLot} from "@/lib/ticketing/lot-sequence-rules";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketDB from "@/models/EventTicketDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const result=(code:string,status=200)=>NextResponse.json({code},{status,headers:{"Cache-Control":"private,no-store"}});
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return result("NOT_FOUND",404);
 if(!isSameOriginMutation(request)||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result("FORBIDDEN",403);
 const {id}=await params;const parsed=z.object({action:z.enum(["join","leave"])}).strict().safeParse(await readSmallJson(request,256));
 if(!/^[a-f0-9]{24}$/i.test(id)||!parsed.success)return result("INVALID",400);const b=parsed.data;
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);if(!actor)return result("FORBIDDEN",403);
 if(!await allowFinancialAction("waitlist",actor.accountId,5))return result("RATE_LIMITED",429);
 await TicketWaitlistDB.init();
 const ok=await withDbTransaction(async session=>{
 if(!await GuestAccountDB.exists({_id:actor.accountId,active:{$ne:false},emailVerified:true}).session(session))return false;
 if(b.action==="leave"){await TicketWaitlistDB.updateOne({eventId:id,accountId:actor.accountId},{$set:{status:"withdrawn"}},{session});return true;}
 const now=new Date();
 const event=await EventDB.findOneAndUpdate({_id:id,ticketingMode:true,published:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
 if(!event)return false;
 const config=await EventTicketConfigDB.findOne({eventId:id,enabled:true,cancelledAt:null,waitlistEnabled:true,registrationClosesAt:{$gt:now}}).session(session);
 if(!config||await EventTicketDB.exists({eventId:id,...holderFilter(actor.accountId),status:{$in:["issued","used","reserved"]}}).session(session))return false;
 const rows=await EventTicketLotDB.find({eventId:id,organizationId:event.organizationId}).select("_id predecessorLotId status startsAt endsAt allocated capacity").session(session).lean<(SequenceLot&{startsAt:Date})[]>();
 const byId=new Map<string,SequenceLot>(rows.map(row=>[String(row._id),row]));
 const current=rows.filter(row=>row.status==="active"&&row.startsAt<=now&&new Date(row.endsAt)>now&&sequenceOpen(row,byId,now));
 if(!current.length||config.allocated<config.capacity&&current.some(row=>(row.allocated??0)<row.capacity))return false;
 const prior=await TicketWaitlistDB.findOne({eventId:id,accountId:actor.accountId}).session(session);
 if(prior?.status==="waiting")return true;
 await TicketWaitlistDB.updateOne({eventId:id,accountId:actor.accountId},{$set:{status:"waiting",joinedAt:now,notifiedAt:null},$inc:{version:1}},{session,upsert:true,setDefaultsOnInsert:false});
 return true;
 });
 return result(ok?"SAVED":"CONFLICT",ok?200:409);
 }catch{return result("UNAVAILABLE",503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/ticket-waitlist",
  kind: "delegated",
  preflight: async () => { if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 256 },
  origin: "handler",
  rate: "handler",
  reason: "TICKETING_EXPERIMENTAL precedes getGuestSessionIdentity; waitlist rate guard and verified-account/event/lot transaction scopes remain in handler."
}, handlePOST);
