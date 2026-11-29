import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { createInvitationToken } from "@/lib/invitation-token";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import EventDB from "@/models/EventDB";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id) ||
      !(await EventDB.exists({ _id: id, organizationId: scope.organizationId, archivedAt: null }))) {
      return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    }

    const token = createInvitationToken(id);
    return NextResponse.json(
      { path: `/convite/${id}?token=${encodeURIComponent(token)}` },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ message: "Não foi possível gerar o link." }, { status: 500 });
  }
}
