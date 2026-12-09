import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { issueFreeTicket, recoverTicket, cancelFreeTicket, TicketError } from "@/lib/ticketing/service";
async function handlePOST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return new NextResponse(null, { status: 404 });
  if (!isSameOriginMutation(request)) return new NextResponse(null, { status: 403 });
  await dbConnect();
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const { id } = await context.params;
  try {
    const {readSmallJson}=await import("@/lib/ticketing/request-body");
    const {allowFinancialAction}=await import("@/lib/ticketing/financial-rate");
    const raw=await readSmallJson(request,512);
    if(!raw||typeof raw!=="object"||Array.isArray(raw)||!/^[a-f0-9]{24}$/i.test(id))return NextResponse.json({code:"INVALID_ACTION"},{status:400});
    const body=raw as Record<string,unknown>;
    if(!["issue","recover","cancel"].includes(String(body.action))||Object.keys(body).some(k=>!(body.action==="issue"?["action","lotId","waitlistOfferId"]:["action","ticketId"]).includes(k))||(body.waitlistOfferId!==undefined&&(typeof body.waitlistOfferId!=="string"||!/^[a-f0-9]{24}$/i.test(body.waitlistOfferId))))return NextResponse.json({code:"INVALID_ACTION"},{status:400});
    if(!await allowFinancialAction("ticket-"+String(body.action),identity.accountId,body.action==="recover"?12:5))return NextResponse.json({code:"RATE_LIMITED"},{status:429,headers:{"Retry-After":"60","Cache-Control":"private, no-store"}});
    const result = body?.action === "issue" ? await issueFreeTicket(id, identity.accountId, typeof body.lotId === "string" ? body.lotId : "", typeof body.waitlistOfferId === "string" ? body.waitlistOfferId : undefined)
      : body?.action === "recover" ? await recoverTicket(id, identity.accountId, typeof body.ticketId==="string"?body.ticketId:undefined)
      : body?.action === "cancel" ? await cancelFreeTicket(id, identity.accountId,typeof body.ticketId==="string"?body.ticketId:undefined)
      : null;
    if (!result) return NextResponse.json({ code: "INVALID_ACTION" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TicketError) return NextResponse.json({ code: error.code }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ code: "TICKET_ERROR" }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/ticket",
  kind: "delegated",
  preflight: async () => { if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return new NextResponse(null, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 512 },
  origin: "handler",
  rate: "handler",
  reason: "TICKETING_EXPERIMENTAL precedes getGuestSessionIdentity; ticket action rate and issue/recover/cancel holder-scoped services remain in handler."
}, handlePOST);
