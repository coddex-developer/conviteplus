import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { isSellerOwner } from "@/lib/ticketing/marketplace";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import { cancelTicketEvent,processCancelledEventRefund } from "@/lib/ticketing/event-cancellation";
export const maxDuration=60;
const result=(code:string,status=200)=>NextResponse.json({code},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true") return result("NOT_FOUND",404);
 if(request.headers.get("origin")!==request.nextUrl.origin || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return result("FORBIDDEN",403);
 const {id}=await params;
 if(!/^[a-f0-9]{24}$/i.test(id)) return result("NOT_FOUND",404);
 const body=await request.json().catch(()=>null);
 try {
  await dbConnect();
  const scope=await getOrganizerScope(request);
  if(!scope || !await isSellerOwner(scope)) return result("FORBIDDEN",403);
  if(!await allowFinancialAction("event-cancellation",String(scope.userId),4)) return result("RATE_LIMITED",429);
  if(body?.action==="cancel" && body.confirmation==="CANCELAR EVENTO" && typeof body.reason==="string" && body.reason.trim().length>=10 && body.reason.length<=500 && (Object.keys(body).length===3 && body.autoRefund===undefined || Object.keys(body).length===4 && typeof body.autoRefund==="boolean"))
   return await cancelTicketEvent(id,scope,body.reason.trim(),body.autoRefund===true) ? result("CANCELLED") : result("CONFLICT",409);
  if(body?.action==="process" && body.confirmed===true && Object.keys(body).length===2) {
   const outcome=await processCancelledEventRefund(id,scope);
   return result(outcome.toUpperCase(),["confirmed","review","empty","deferred"].includes(outcome)?200:outcome==="unavailable"?503:409);
  }
  return result("INVALID_REQUEST",400);
 }catch{return result("UNAVAILABLE",503);}
}
