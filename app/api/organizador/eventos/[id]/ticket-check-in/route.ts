import { authorizeGateEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { organizerAuthorizationError } from "@/lib/organizer-auth";
import {getTicketGateScope} from "@/lib/ticketing/gate-scope";
import { checkInTicket, TicketError } from "@/lib/ticketing/service";
import { allowTicketScan } from "@/lib/ticketing/scan-rate";
import {recordAudit} from "@/lib/audit";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import EventDB from "@/models/EventDB";
import { mayCheckIn } from "@/lib/ticketing/gate-permission";
const headers = { "Cache-Control": "private, no-store" };
function denied(code: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ code }, { status, headers: { ...headers, ...extra } });
}
async function handlePOST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return denied("NOT_FOUND", 404);
  if (!isSameOriginMutation(request) || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return denied("FORBIDDEN", 403);
  const { id } = await context.params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return denied("INVALID_EVENT", 400);
  try {
    await dbConnect();
    const scope = await getTicketGateScope(request,id);
    if (!scope) return organizerAuthorizationError();
    if (!await mayCheckIn(id,scope)) return denied("FORBIDDEN", 403);
    if (!await allowTicketScan(String(scope.organizationId), String(scope.userId))) return denied("RATE_LIMITED", 429, { "Retry-After": "60" });
    const {readSmallJson}=await import("@/lib/ticketing/request-body");
    const {isTicketTokenFormat}=await import("@/lib/ticketing/token-format");
    const body=await readSmallJson(request,256);
    if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(key=>!["token","source"].includes(key))||!("token" in body)||!isTicketTokenFormat(body.token)||("source" in body && !["scan","manual"].includes(String(body.source))))return denied("INVALID_TICKET",400);
    try{
      const result=await checkInTicket(id,body.token,scope,"source" in body && body.source==="manual"?"manual":"scan");
      return NextResponse.json({...result,code:"CHECK_IN_APPROVED"},{headers});
    }catch(error){
      if(error instanceof TicketError&&["INVALID_TICKET","TICKET_ALREADY_USED","TICKET_CANCELLED","TICKET_NOT_APPROVED"].includes(error.code)){
        try{if(await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true})&&await allowFinancialAction("gate-security-log",String(scope.userId),10))await recordAudit({actorId:scope.userId,organizationId:scope.organizationId,role:"organizer",resourceId:id,action:"ticket.gate.denied",reason:error.code});}catch{/* Do not turn a refusal into an approval. */}
      }throw error;
    }
  } catch (error) {
    if (error instanceof TicketError) {
      if (error.code === "TICKET_ALREADY_USED" && error.admission) return NextResponse.json({ code: error.code, admission: error.admission }, { status: error.status, headers });
      return denied(error.code, error.status);
    }
    return denied("CHECK_IN_ERROR", 503);
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-check-in", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  authorize: authorizeGateEventRoute,
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: "handler",
  reason: "allowTicketScan aplica180leituras/minuto por usuário e organização; permissões são verificadas por evento.",
}, handlePOST);
