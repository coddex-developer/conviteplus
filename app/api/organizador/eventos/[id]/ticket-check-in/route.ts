import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { checkInTicket, TicketError } from "@/lib/ticketing/service";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (process.env.TICKETING_EXPERIMENTAL !== "true") return new NextResponse(null, { status: 404 });
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  await dbConnect();
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  try {
    return NextResponse.json(await checkInTicket(id, body?.token, scope), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TicketError) return NextResponse.json({ code: error.code }, { status: error.status });
    return NextResponse.json({ code: "CHECK_IN_ERROR" }, { status: 500 });
  }
}
