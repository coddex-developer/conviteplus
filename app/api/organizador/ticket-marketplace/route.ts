import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { beginSellerOAuth } from "@/lib/ticketing/marketplace";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
async function handlePOST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const scope = await getOrganizerScope(request);
  if (!scope) return new NextResponse(null, { status: 401 });
  const proof = await requireOrganizerFinancialMfa(request, scope);
  if (proof instanceof NextResponse) return proof;
  const url = await beginSellerOAuth(scope, proof);
  if (!url) return new NextResponse(null, { status: 409 });
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/ticket-marketplace", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
