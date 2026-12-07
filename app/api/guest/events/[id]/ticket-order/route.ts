import { NextRequest, NextResponse } from "next/server";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { startTestOrder } from "@/lib/ticketing/orders";
import { TicketError } from "@/lib/ticketing/service";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import dbConnect from "@/lib/mongodb";
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await marketplaceSettings())) return new NextResponse(null, { status: 404 });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") || request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const body = await request.json().catch(() => null);
  if (!body || Object.keys(body).some(k=>!["lotId","expectedPriceCents","quantity","coupon"].includes(k)) || typeof body.lotId !== "string" || !Number.isSafeInteger(body.expectedPriceCents)) return NextResponse.json({ code: "INVALID_LOT" }, { status: 400, headers });
  try {
    await dbConnect();
    if (!await allowFinancialAction("guest-order", identity.accountId, 10)) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
    return NextResponse.json(await startTestOrder((await params).id, body.lotId, identity.accountId, body.expectedPriceCents,body.quantity??1,body.coupon), { headers });
  }
  catch (error) { return NextResponse.json({ code: error instanceof TicketError ? error.code : "ORDER_ERROR" }, { status: error instanceof TicketError ? error.status : 500, headers }); }
}
