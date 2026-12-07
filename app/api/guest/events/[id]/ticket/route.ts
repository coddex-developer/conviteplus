import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import { issueFreeTicket, recoverTicket, cancelFreeTicket, TicketError } from "@/lib/ticketing/service";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return new NextResponse(null, { status: 404 });
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  await dbConnect();
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  try {
    const result = body?.action === "issue" ? await issueFreeTicket(id, identity.accountId, typeof body.lotId === "string" ? body.lotId : "")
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
