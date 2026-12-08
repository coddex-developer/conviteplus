import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { invitationDesignForClient } from "@/lib/invitation-design";
import EventDB from "@/models/EventDB";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";

/** Lista as versões do convite; com `?numero=N` devolve o design daquela versão para aplicar no Studio (sem gravar nada). */
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) {
      return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    }
    const event = await EventDB.exists({ _id: id, organizationId: scope.organizationId });
    if (!event) return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });

    const requested = request.nextUrl.searchParams.get("numero");
    if (requested !== null) {
      const number = Number(requested);
      if (!Number.isInteger(number) || number < 1) {
        return NextResponse.json({ message: "Versão inválida." }, { status: 400 });
      }
      const revision = await InvitationRevisionDB.findOne({ eventId: event._id, number }).select("design").lean();
      const design = invitationDesignForClient(revision?.design);
      return design
        ? NextResponse.json({ design }, { headers: { "Cache-Control": "private, no-store" } })
        : NextResponse.json({ message: "Versão não encontrada." }, { status: 404 });
    }

    const revisions = await InvitationRevisionDB.find({ eventId: event._id })
      .select("number action createdAt").sort({ number: -1 }).limit(20).lean();
    return NextResponse.json({
      revisions: revisions.map((entry) => ({ number: entry.number, action: entry.action, createdAt: entry.createdAt })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar as versões." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/versoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);
