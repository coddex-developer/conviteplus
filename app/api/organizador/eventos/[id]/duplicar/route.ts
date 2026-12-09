import { NextRequest, NextResponse } from "next/server";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { authorizeOrganizerEventTools } from "@/features/events/server/organizer-event-tools";
import { duplicateOrganizerEvent } from "@/features/events/server/duplicate-event";
import { CopyEventInput, EventCopyError } from "@/features/events/domain/event-copy";
import { EventPlanLimitError } from "@/lib/billing";
import { ImageOwnershipError } from "@/lib/managed-event-images";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";

type Context = { params: Promise<{ id: string }> };
async function duplicate(request: NextRequest, { params }: Context) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const input = CopyEventInput.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ code: "INVALID_BODY", message: "Confira o nome, a data e o horário do novo evento." }, { status: 400 });
  try {
    const result = await duplicateOrganizerEvent(scope, (await params).id, input.data);
    return NextResponse.json({ ...result, published: false }, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    if (error instanceof EventCopyError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    if (error instanceof EventPlanLimitError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    if (error instanceof ImageOwnershipError) return NextResponse.json({ code: "IMAGE_UNAVAILABLE", message: error.message }, { status: 409 });
    logApiError("organizer.event.duplicate");
    return NextResponse.json({ message: "Não foi possível criar o rascunho. Tente novamente." }, { status: 500 });
  }
}
export const POST = withApiContract({ method: "POST", route: "/api/organizador/eventos/[id]/duplicar", kind: "private", authorize: authorizeOrganizerEventTools,
  body: { type: "json", maxBytes: 2048 }, origin: "same-origin", rate: { limit: 10, seconds: 60 },
}, duplicate);
