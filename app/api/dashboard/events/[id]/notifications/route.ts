import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  EventNotificationsPatchSchema,
  isEventObjectId,
  loadEventNotificationSettings,
  updateEventNotificationSettings,
} from "@/lib/event-notification-settings";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

async function handleGET(request: NextRequest, { params }: RouteContext) {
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
  } catch  {
    logApiError("/api/dashboard/events/[id]/notifications");
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações do evento" },
      { status: 500 },
    );
  }
}

async function handlePATCH(request: NextRequest, { params }: RouteContext) {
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
  } catch  {
    logApiError("/api/dashboard/events/[id]/notifications");
    return NextResponse.json(
      { message: "Não foi possível atualizar as notificações do evento" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/events/[id]/notifications", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/events/[id]/notifications", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
