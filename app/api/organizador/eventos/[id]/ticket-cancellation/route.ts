import { isSameOriginMutation } from "@/shared/http/route";
import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { isSellerOwner } from "@/lib/ticketing/marketplace";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import { cancelTicketEvent,processCancelledEventRefund } from "@/lib/ticketing/event-cancellation";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
export const maxDuration=60;
const result=(code:string,status=200)=>NextResponse.json({code},{status,headers:{"Cache-Control":"private,no-store"}});
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true") return result("NOT_FOUND",404);
 if(!isSameOriginMutation(request) || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return result("FORBIDDEN",403);
 const {id}=await params;
 if(!/^[a-f0-9]{24}$/i.test(id)) return result("NOT_FOUND",404);
 const parsed=z.discriminatedUnion("action",[z.object({action:z.literal("cancel"),confirmation:z.literal("CANCELAR EVENTO"),reason:z.string().trim().min(10).max(500),autoRefund:z.boolean().optional()}).strict(),z.object({action:z.literal("process"),confirmed:z.literal(true)}).strict()]).safeParse(await readSmallJson(request,4096));
 if(!parsed.success)return result("INVALID_REQUEST",400);const body=parsed.data;
 try {
  await dbConnect();
  const scope=await getOrganizerScope(request);
  if(!scope || !await isSellerOwner(scope)) return result("FORBIDDEN",403);
  const proof = await requireOrganizerFinancialMfa(request, scope);
  if (proof instanceof NextResponse) return proof;
  if(!await allowFinancialAction("event-cancellation",String(scope.userId),4)) return result("RATE_LIMITED",429);
  if(body.action==="cancel")
   return await cancelTicketEvent(id,scope,body.reason.trim(),body.autoRefund===true,proof) ? result("CANCELLED") : result("CONFLICT",409);
  if(body.action==="process") {
   const outcome=await processCancelledEventRefund(id,scope);
   return result(outcome.toUpperCase(),["confirmed","review","empty","deferred"].includes(outcome)?200:outcome==="unavailable"?503:409);
  }
  return result("INVALID_REQUEST",400);
 }catch{return result("UNAVAILABLE",503);}
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-cancellation", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  unauthorizedStatus: 403,
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handlePOST);
