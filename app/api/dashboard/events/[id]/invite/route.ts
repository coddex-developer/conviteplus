import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { createInvitationToken } from "@/lib/invitation-token";
import mongoose from "mongoose";
import EventDB from "@/models/EventDB";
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
    if (!(await EventDB.exists({ _id: id, archivedAt: null }))) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ token: createInvitationToken(id) });
  } catch  {
    logApiError("/api/dashboard/events/[id]/invite");
    return NextResponse.json(
      { message: "Não foi possível gerar o link do convite" },
      { status: 503 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/events/[id]/invite", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);
