import { withApiContract, logApiError } from "@/shared/http/contract";
import { connection, NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { getBillingEntitlements } from "@/lib/billing";
import { organizerBillingVersion } from "@/lib/organizer-billing-version";

async function handleGET(request: NextRequest) {
  await connection();
  try {
    await dbConnect();
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const billing = await getBillingEntitlements(new Types.ObjectId(String(scope.organizationId)));
    return NextResponse.json(
      { version: organizerBillingVersion(billing), availableCredits: billing.availableCredits },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    logApiError("Erro ao consultar saldo do organizador:");
    return NextResponse.json({ message: "Não foi possível consultar o saldo." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/saldo", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);
