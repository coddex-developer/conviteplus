import { connection, NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { getBillingEntitlements } from "@/lib/billing";
import { organizerBillingVersion } from "@/lib/organizer-billing-version";

export async function GET(request: NextRequest) {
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
  } catch (error) {
    console.error("Erro ao consultar saldo do organizador:", error);
    return NextResponse.json({ message: "Não foi possível consultar o saldo." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
