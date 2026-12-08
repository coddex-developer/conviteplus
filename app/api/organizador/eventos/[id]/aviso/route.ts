import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import {
  getEventBroadcastOverview,
  sendEventBroadcast,
  unknownBroadcastVariables,
} from "@/lib/event-broadcast";
import { BroadcastSchema, broadcastUnavailableResponse } from "@/lib/event-broadcast-http";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import EventDB from "@/models/EventDB";

type RouteContext = { params: Promise<{ id: string }> };

// Intervalo mínimo entre avisos do mesmo evento: protege contra duplo clique e abuso.
const BROADCAST_COOLDOWN_MS = 60_000;

function notFound() {
  return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
}

async function handleGET(request: NextRequest, { params }: RouteContext) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();
    const overview = await getEventBroadcastOverview(id, scope.organizationId);
    return overview
      ? NextResponse.json(overview, { headers: { "Cache-Control": "private, no-store" } })
      : notFound();
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar os destinatários." }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest, { params }: RouteContext) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const body = BroadcastSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json({ message: "Confira os dados informados.", issues: body.error.issues }, { status: 400 });
    }
    const unknown = unknownBroadcastVariables(
      body.data.subject, body.data.message, body.data.button?.label ?? "", body.data.button?.url ?? "",
    );
    if (unknown.length > 0) {
      return NextResponse.json({ message: `Variável desconhecida: ${unknown.map((name) => `{{${name}}}`).join(", ")}` }, { status: 400 });
    }

    // Destinatários são recalculados no servidor a partir do evento da organização; ids do cliente só selecionam.
    if (!(await EventDB.exists({ _id: id, organizationId: scope.organizationId, archivedAt: null }))) return notFound();
    const recent = await EmailNotificationDB.exists({
      eventId: id,
      type: "broadcast",
      createdAt: { $gt: new Date(Date.now() - BROADCAST_COOLDOWN_MS) },
    });
    if (recent) {
      return NextResponse.json({ message: "Um aviso foi enviado há instantes. Aguarde um minuto para enviar outro." }, { status: 429 });
    }

    const outcome = await sendEventBroadcast({
      eventId: id,
      organizationId: scope.organizationId,
      recipientIds: body.data.recipientIds,
      subject: body.data.subject,
      message: body.data.message,
      button: body.data.button,
    });
    return outcome.status === "unavailable"
      ? broadcastUnavailableResponse(outcome.reason)
      : NextResponse.json(outcome.result);
  } catch {
    return NextResponse.json({ message: "Não foi possível enviar o aviso aos convidados." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/aviso", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/aviso", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 65536 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
