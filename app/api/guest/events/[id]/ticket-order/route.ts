import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import { NextRequest, NextResponse } from "next/server";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { startTicketOrder } from "@/lib/ticketing/orders";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {parseCartLines} from "@/lib/ticketing/cart-rules";
import { TicketError } from "@/lib/ticketing/service";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import dbConnect from "@/lib/mongodb";
const headers = { "Cache-Control": "private, no-store" };
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await marketplaceSettings())) return new NextResponse(null, { status: 404 });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") || !isSameOriginMutation(request)) return new NextResponse(null, { status: 403 });
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const raw=await readSmallJson(request,4096);const body=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:null;
  const lines=body?parseCartLines(body.lines??[{lotId:body.lotId,expectedPriceCents:body.expectedPriceCents,quantity:body.quantity??1}]):null;
  if(!body||!lines||Object.keys(body).some(k=>!(body.lines!==undefined?["lines","coupon","waitlistOfferId"]:["lotId","expectedPriceCents","quantity","coupon","waitlistOfferId"]).includes(k))||(body.coupon!==undefined&&typeof body.coupon!=="string")||(body.waitlistOfferId!==undefined&&(typeof body.waitlistOfferId!=="string"||!/^[a-f0-9]{24}$/i.test(body.waitlistOfferId))))return NextResponse.json({code:"INVALID_CART"},{status:400,headers});
  try {
    await dbConnect();
    if (!await allowFinancialAction("guest-order", identity.accountId, 10)) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
    return NextResponse.json(await startTicketOrder((await params).id,identity.accountId,lines,body.coupon,typeof body.waitlistOfferId==="string"?body.waitlistOfferId:undefined), { headers });
  }
  catch (error) { return NextResponse.json({ code: error instanceof TicketError ? error.code : "ORDER_ERROR" }, { status: error instanceof TicketError ? error.status : 500, headers }); }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/ticket-order",
  kind: "delegated",
  preflight: async () => { if (!(await marketplaceSettings())) return new NextResponse(null, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 4096 },
  origin: "handler",
  rate: "handler",
  reason: "marketplaceSettings precedes getGuestSessionIdentity; guest-order rate guard and startTicketOrder resource/transaction/idempotency checks remain in handler."
}, handlePOST);
