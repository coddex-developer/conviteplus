import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  getEventBroadcastOverview,
  sendEventBroadcast,
  unknownBroadcastVariables,
} from "@/lib/event-broadcast";
import { BroadcastSchema, broadcastUnavailableResponse } from "@/lib/event-broadcast-http";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

async function handleGET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    const overview = await getEventBroadcastOverview(id);
    if (!overview) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    return NextResponse.json(overview);
  } catch  {
    logApiError("/api/dashboard/events/[id]/broadcast");
    return NextResponse.json(
      { message: "Não foi possível carregar os destinatários" },
      { status: 500 },
    );
  }
}

async function handlePOST(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = BroadcastSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados informados", issues: result.error.issues },
      { status: 400 },
    );
  }

  const unknownVariables = unknownBroadcastVariables(
    result.data.subject,
    result.data.message,
    result.data.button?.label ?? "",
    result.data.button?.url ?? "",
  );
  if (unknownVariables.length > 0) {
    return NextResponse.json(
      { message: `Variável desconhecida: ${unknownVariables.map((name) => `{{${name}}}`).join(", ")}` },
      { status: 400 },
    );
  }

  try {
    const outcome = await sendEventBroadcast({
      eventId: id,
      recipientIds: result.data.recipientIds,
      subject: result.data.subject,
      message: result.data.message,
      button: result.data.button,
    });

    if (outcome.status === "unavailable") {
      return broadcastUnavailableResponse(outcome.reason, true);
    }

    return NextResponse.json(outcome.result);
  } catch  {
    logApiError("/api/dashboard/events/[id]/broadcast");
    return NextResponse.json(
      { message: "Não foi possível enviar o aviso aos convidados" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/events/[id]/broadcast", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 10, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/events/[id]/broadcast", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 65536 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
