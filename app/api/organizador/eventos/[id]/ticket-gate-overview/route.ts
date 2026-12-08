import { withApiContract } from "@/shared/http/contract";
import { getOrganizerScope } from "@/lib/organizer-auth";
import {NextRequest,NextResponse} from "next/server";
import {Types} from "mongoose";
import dbConnect from "@/lib/mongodb";
import {ticketValue} from "@/lib/ticketing/settings";
import {getTicketGateScope} from "@/lib/ticketing/gate-scope";
import {mayCheckIn} from "@/lib/ticketing/gate-permission";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
const result=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function handleGET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(await ticketValue("TICKETING_EXPERIMENTAL")!=="true"||!/^[a-f0-9]{24}$/i.test(id))return result({},404);
 try{await dbConnect();const scope=await getTicketGateScope(request,id);if(!scope||!await mayCheckIn(id,scope))return result({},403);
 if(!await allowFinancialAction("gate-overview",String(scope.userId),12))return result({},429);
 if(!await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}))return result({},404);
 const filter={eventId:new Types.ObjectId(id),status:"used",checkedInAt:{$type:"date"}};
 const [total,recent]=await Promise.all([EventTicketDB.countDocuments(filter),EventTicketDB.find(filter).select("_id checkedInAt").sort({checkedInAt:-1,_id:-1}).limit(20).lean<{_id:Types.ObjectId;checkedInAt:Date}[]>()]);
 return result({total,recent:recent.map(row=>({id:String(row._id),checkedInAt:row.checkedInAt.toISOString()}))});
 }catch{return result({},503);}
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/ticket-gate-overview", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handleGET);
