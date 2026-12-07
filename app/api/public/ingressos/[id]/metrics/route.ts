import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {isEventPublicationActive} from "@/lib/billing";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketTrafficDB from "@/models/TicketTrafficDB";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||(await ticketValue("TICKETING_FREE_ENABLED"))!=="true")return new NextResponse(null,{status:404});
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return new NextResponse(null,{status:403});
 const {id}=await params;const b=await request.json().catch(()=>null);
 if(!/^[a-f0-9]{24}$/i.test(id)||!b||Object.keys(b).length!==2||b.consent!==true||!["view","select"].includes(b.kind))return new NextResponse(null,{status:400});
 try{
 await dbConnect();const event=await EventDB.findOne({_id:id,published:true,ticketingMode:true,archivedAt:null}).select("published billingGrant");
 if(!event||!await isEventPublicationActive(event)||!await EventTicketConfigDB.exists({eventId:id,enabled:true,cancelledAt:null,registrationClosesAt:{$gt:new Date()}}))return new NextResponse(null,{status:404});
 // Event-wide cap, no IP, cookies, fingerprints or identifying dimensions.
 if(!await allowFinancialAction("ticket-metrics",id,500))return new NextResponse(null,{status:429});
 const day=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Sao_Paulo"}).format(new Date());
 const field=b.kind==="view"?"views":"selections";
 await TicketTrafficDB.updateOne({eventId:id,day},{$inc:{[field]:1}},{upsert:true,setDefaultsOnInsert:false});
 return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return new NextResponse(null,{status:503});}
}
