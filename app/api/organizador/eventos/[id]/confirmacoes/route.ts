import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { EventPlanLimitError } from "@/lib/billing";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { decideOrganizerRequest } from "@/lib/organizer-attendance";

const Decision = z.object({
  requestId: z.string().regex(/^[0-9a-f]{24}$/i),
  decision: z.enum(["approved", "rejected"]),
}).strict();

async function handlePATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    const result = Decision.safeParse(await request.json().catch(() => null));
    if (!result.success) return NextResponse.json({ message: "Pedido inválido." }, { status: 400 });

    const outcome = await decideOrganizerRequest(scope, id, result.data.requestId, result.data.decision);
    if (outcome === "ok") return NextResponse.json({ decision: result.data.decision });
    const messages = {
      missing: { status: 404, message: "Evento ativo ou pedido não encontrado." },
      closed: { status: 410, message: "O prazo do evento foi encerrado." },
      reviewed: { status: 409, message: "O pedido já foi analisado." },
      unlinked: { status: 409, message: "O pedido ainda precisa de um convidado vinculado." },
    };
    return NextResponse.json({ message: messages[outcome].message }, { status: messages[outcome].status });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    return NextResponse.json({ message: "Não foi possível analisar o pedido." }, { status: 500 });
  }
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]/confirmacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
