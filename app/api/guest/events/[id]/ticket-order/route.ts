import { NextRequest, NextResponse } from "next/server";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { startTestOrder } from "@/lib/ticketing/orders";
import { TicketError } from "@/lib/ticketing/service";
const headers = { "Cache-Control": "no-store" };
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!marketplaceSettings()) return new NextResponse(null, { status: 404 });
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const body = await request.json().catch(() => null);
  if (typeof body?.lotId !== "string") return NextResponse.json({ code: "INVALID_LOT" }, { status: 400, headers });
  try { return NextResponse.json(await startTestOrder((await params).id, body.lotId, identity.accountId), { headers }); }
  catch (error) { return NextResponse.json({ code: error instanceof TicketError ? error.code : "ORDER_ERROR" }, { status: error instanceof TicketError ? error.status : 500, headers }); }
}
