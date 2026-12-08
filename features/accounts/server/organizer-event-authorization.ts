import type { NextRequest } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { getTicketGateScope } from "@/lib/ticketing/gate-scope";
import EventDB from "@/models/EventDB";
type Context = { params: Promise<{ id: string }> };
/** Resource scope is checked before parsing, in addition to transactional domain guards. */
export async function authorizeOrganizerEventRoute(request: NextRequest, context: Context) {
  const scope = await getOrganizerScope(request);
  if (!scope) return null;
  const { id } = await context.params;
  if (!/^[a-f0-9]{24}$/i.test(id) || !await EventDB.exists({ _id: id, organizationId: scope.organizationId })) {
    // An authenticated organizer must not learn whether another tenant owns
    // this ID. Keep the same 404 as a missing event, before reading the body.
    return Response.json({ message: "Evento não encontrado." }, { status: 404 });
  }
  return { subject: String(scope.organizationId) + ":" + String(scope.userId) };
}
/** Standalone gate operators have explicit per-event grants, never organization membership. */
export async function authorizeGateEventRoute(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const scope = await getTicketGateScope(request, id);
  return scope ? { subject: String(scope.organizationId) + ":" + String(scope.userId) } : null;
}
