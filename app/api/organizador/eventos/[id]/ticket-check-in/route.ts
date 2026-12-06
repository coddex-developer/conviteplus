import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { checkInTicket, TicketError } from "@/lib/ticketing/service";
import { allowTicketScan } from "@/lib/ticketing/scan-rate";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
const headers = { "Cache-Control": "private, no-store" };
function denied(code: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ code }, { status, headers: { ...headers, ...extra } });
}
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (process.env.TICKETING_EXPERIMENTAL !== "true") return denied("NOT_FOUND", 404);
  if (request.headers.get("origin") !== request.nextUrl.origin || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return denied("FORBIDDEN", 403);
  const { id } = await context.params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return denied("INVALID_EVENT", 400);
  try {
    await dbConnect();
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" })) return denied("FORBIDDEN", 403);
    if (!await allowTicketScan(String(scope.organizationId), String(scope.userId))) return denied("RATE_LIMITED", 429, { "Retry-After": "60" });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.token !== "string" || body.token.length !== 43) return denied("INVALID_TICKET", 400);
    const result = await checkInTicket(id, body.token, scope);
    return NextResponse.json({ ...result, code: "CHECK_IN_APPROVED" }, { headers });
  } catch (error) {
    if (error instanceof TicketError) return denied(error.code, error.status);
    return denied("CHECK_IN_ERROR", 503);
  }
}
