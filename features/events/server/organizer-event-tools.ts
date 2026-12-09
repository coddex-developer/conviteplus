import { NextResponse, type NextRequest } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import EventDB from "@/models/EventDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { ticketValue } from "@/lib/ticketing/settings";

type Context = { params: Promise<{ id: string }> };
export async function authorizeOrganizerEventTools(request: NextRequest, { params }: Context) {
  const scope = await getOrganizerScope(request);
  if (!scope) return null;
  const { id } = await params;
  const event = /^[a-f0-9]{24}$/i.test(id) ? await EventDB.findOne({ _id: id, organizationId: scope.organizationId }).select("ticketingMode").lean() : null;
  if (!event || (event.ticketingMode && (await ticketValue("TICKETING_EXPERIMENTAL") !== "true" || !await OrganizationMemberDB.exists({ ...scope, active: true, role: "owner" })))) {
    return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
  }
  return { subject: String(scope.organizationId) + ":" + String(scope.userId) };
}
