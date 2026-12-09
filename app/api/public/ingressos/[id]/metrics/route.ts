import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketTrafficDB from "@/models/TicketTrafficDB";
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||(await ticketValue("TICKETING_FREE_ENABLED"))!=="true")return new NextResponse(null,{status:404});
 if(!isSameOriginMutation(request)||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return new NextResponse(null,{status:403});
 const {id}=await params;const b=await request.json().catch(()=>null);
 if(!/^[a-f0-9]{24}$/i.test(id)||!b||Object.keys(b).length!==2||b.consent!==true||!["view","select"].includes(b.kind))return new NextResponse(null,{status:400});
 try{
 await dbConnect();const event=await EventDB.findOne({_id:id,published:true,ticketingMode:true,archivedAt:null}).select("published billingGrant");
 if(!event||!await EventTicketConfigDB.exists({eventId:id,enabled:true,cancelledAt:null,publicationPausedAt:null,registrationClosesAt:{$gt:new Date()}}))return new NextResponse(null,{status:404});
 // Event-wide cap, no IP, cookies, fingerprints or identifying dimensions.
 if(!await allowFinancialAction("ticket-metrics",id,500))return new NextResponse(null,{status:429});
 const day=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Sao_Paulo"}).format(new Date());
 const field=b.kind==="view"?"views":"selections";
 await TicketTrafficDB.updateOne({eventId:id,day},{$inc:{[field]:1}},{upsert:true,setDefaultsOnInsert:false});
 return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return new NextResponse(null,{status:503});}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/public/ingressos/[id]/metrics",
  kind: "public",
  preflight: async () => { if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || (await ticketValue("TICKETING_FREE_ENABLED")) !== "true") return new NextResponse(null, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 256 },
  origin: "handler",
  rate: "handler",
  reason: "TICKETING_EXPERIMENTAL/FREE gates and explicit consent precede an event-only ticket-metrics atomic rate cap; no IP, cookies or visitor fingerprint is recorded.",
  response: "preserve"
}, handlePOST);
