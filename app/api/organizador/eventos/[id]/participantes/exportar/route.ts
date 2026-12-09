import { NextRequest, NextResponse } from "next/server";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { authorizeOrganizerEventTools } from "@/features/events/server/organizer-event-tools";
import { organizerParticipantCsv } from "@/features/events/server/participant-export";
import { ParticipantExportError } from "@/features/events/domain/participant-export";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";

type Context = { params: Promise<{ id: string }> };
async function download(request: NextRequest, { params }: Context) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const { id } = await params;
  try {
    const result = await organizerParticipantCsv(scope, id, request.nextUrl.searchParams.get("estado") || undefined);
    return new NextResponse(result.csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="participantes-${id}.csv"`, "X-Export-Row-Count": String(result.count), "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof ParticipantExportError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    logApiError("organizer.participant.export");
    return NextResponse.json({ message: "Não foi possível exportar os participantes. Tente novamente." }, { status: 500 });
  }
}
export const GET = withApiContract({ method: "GET", route: "/api/organizador/eventos/[id]/participantes/exportar", kind: "private", authorize: authorizeOrganizerEventTools,
  body: { type: "none" }, origin: "none", rate: { limit: 10, seconds: 60 }, response: "preserve",
}, download);
