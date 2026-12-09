import { isSameOriginMutation } from "@/shared/http/route";
import { authorizeGateEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import dbConnect from "@/lib/mongodb";
import {ticketValue} from "@/lib/ticketing/settings";
import {getTicketGateScope} from "@/lib/ticketing/gate-scope";
import {mayCheckIn} from "@/lib/ticketing/gate-permission";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {holderFilter} from "@/lib/ticketing/holder";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import UserDB from "@/models/UserDB";
const result=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;if(await ticketValue("TICKETING_EXPERIMENTAL")!=="true"||!/^[a-f0-9]{24}$/i.test(id))return result({},404);
 if(!isSameOriginMutation(request))return result({},403);
 await dbConnect();const scope=await getTicketGateScope(request,id);if(!scope||!await mayCheckIn(id,scope))return result({},403);
 if(!await allowFinancialAction("gate-lookup",String(scope.userId),10))return result({},429);
 if(!await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}))return result({},404);
 const parsed=z.object({email:z.string().trim().max(254).email()}).strict().safeParse(await readSmallJson(request,512));if(!parsed.success)return result({},400);
 const account=await GuestAccountDB.findOne({email:parsed.data.email.toLowerCase(),emailVerified:true,active:{$ne:false}}).select("_id name").lean();
 if(!account)return result({tickets:[]});
 const tickets=await EventTicketDB.find({eventId:id,...holderFilter(account._id)}).select("_id lotId status seatNumber checkedInAt checkedInBy").limit(30).lean();
 const lots=await EventTicketLotDB.find({eventId:id,organizationId:scope.organizationId,_id:{$in:tickets.map(t=>t.lotId)}}).select("_id name").lean();
 const names=new Map(lots.map(l=>[String(l._id),l.name]));
 const operators=await UserDB.find({_id:{$in:tickets.flatMap(t=>t.checkedInBy?[t.checkedInBy]:[])},role:"organizer"}).select("_id name").limit(30).lean();
 const operatorNames=new Map(operators.map(operator=>[String(operator._id),operator.name]));
 return result({tickets:tickets.map(t=>({id:String(t._id),name:account.name||"Titular",lot:names.get(String(t.lotId))??"Ingresso",number:t.seatNumber??1,status:t.status,checkedInAt:t.checkedInAt??null,checkedInBy:operatorNames.get(String(t.checkedInBy))??null}))});
 }catch{return result({},503);}
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-gate-lookup", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  unauthorizedStatus: 403,
  authorize: authorizeGateEventRoute,
  body: { type: "json", maxBytes: 512 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handlePOST);
