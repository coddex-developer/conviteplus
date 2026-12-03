import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  EventNotificationsPatchSchema,
  isEventObjectId,
  loadEventNotificationSettings,
  updateEventNotificationSettings,
} from "@/lib/event-notification-settings";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!isEventObjectId(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    const settings = await loadEventNotificationSettings({ _id: id });
    return settings
      ? NextResponse.json(settings)
      : NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
  } catch (error) {
    console.error("Erro ao carregar notificações do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações do evento" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!isEventObjectId(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = EventNotificationsPatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados informados", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const update = await updateEventNotificationSettings({ _id: id }, result.data);
    if (update.status === "not_found") {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (update.status === "invalid") {
      return NextResponse.json({ message: update.message }, { status: 400 });
    }
    return NextResponse.json({
      message: "Notificações do evento atualizadas",
      ...update.settings,
    });
  } catch (error) {
    console.error("Erro ao atualizar notificações do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar as notificações do evento" },
      { status: 500 },
    );
  }
}
