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

export async function GET(request: NextRequest, { params }: RouteContext) {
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
  } catch (error) {
    console.error("Erro ao carregar os destinatários do aviso:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os destinatários" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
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
  } catch (error) {
    console.error("Erro ao enviar o aviso aos convidados:", error);
    return NextResponse.json(
      { message: "Não foi possível enviar o aviso aos convidados" },
      { status: 500 },
    );
  }
}
