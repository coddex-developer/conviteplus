import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { createInvitationToken } from "@/lib/invitation-token";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import EventDB from "@/models/EventDB";
import { isEventPublicationActive } from "@/lib/billing";

async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) {
      return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    }
    const event = await EventDB.findOne({
      _id: id,
      organizationId: scope.organizationId,
      archivedAt: null,
      published: true,
    }).select("organizationId billingGrant published").lean();
    if (!event || !(await isEventPublicationActive(event))) {
      return NextResponse.json({
        code: "PUBLICATION_EXPIRED",
        message: "Este evento não possui uma publicação ativa.",
      }, { status: 409 });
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

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/convite", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);
