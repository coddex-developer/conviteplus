import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import {
  EventNotificationsPatchSchema,
  isEventObjectId,
  loadEventNotificationSettings,
  updateEventNotificationSettings,
  type EventNotificationScope,
} from "@/lib/event-notification-settings";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";

type RouteContext = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
}

// Configurações e mensagens permanecem acessíveis mesmo com o convite despublicado; apenas o disparo é bloqueado.
async function ownedEvent(request: NextRequest, { params }: RouteContext) {
  const scope = await getOrganizerScope(request);
  if (!scope) return { error: organizerAuthorizationError() };
  const { id } = await params;
  if (!isEventObjectId(id)) return { error: notFound() };
  const filter = { _id: id, organizationId: scope.organizationId, archivedAt: null } as EventNotificationScope;
  return { filter };
}

async function handleGET(request: NextRequest, context: RouteContext) {
  const { filter, error } = await ownedEvent(request, context);
  if (!filter) return error;
  try {
    const settings = await loadEventNotificationSettings(filter);
    return settings
      ? NextResponse.json(settings, { headers: { "Cache-Control": "private, no-store" } })
      : notFound();
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar as notificações do evento." }, { status: 500 });
  }
}

async function handlePATCH(request: NextRequest, context: RouteContext) {
  const { filter, error } = await ownedEvent(request, context);
  if (!filter) return error;
  const body = EventNotificationsPatchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ message: "Confira os dados informados.", issues: body.error.issues }, { status: 400 });
  }
  try {
    const update = await updateEventNotificationSettings(filter, body.data);
    if (update.status === "not_found") return notFound();
    if (update.status === "invalid") return NextResponse.json({ message: update.message }, { status: 400 });
    return NextResponse.json({ message: "Notificações do evento atualizadas", ...update.settings });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar as notificações do evento." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 131072 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
