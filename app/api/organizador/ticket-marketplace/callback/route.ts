import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { completeSellerOAuth, marketplaceSettings } from "@/lib/ticketing/marketplace";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
async function handleGET(request: NextRequest) {
  const settings = (await marketplaceSettings());
  if (!settings) return new NextResponse(null, { status: 404 });
  const scope = await getOrganizerScope(request);
  const proof = scope && await requireOrganizerFinancialMfa(request, scope);
  const ok = scope && proof && !(proof instanceof NextResponse) && await completeSellerOAuth(scope, request.nextUrl.searchParams.get("code") ?? "", request.nextUrl.searchParams.get("state") ?? "", proof).catch(() => false);
  return NextResponse.redirect(new URL("/organizador/ingressos/recebimentos?status=" + (ok ? "conectado" : "erro"), settings.origin));
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/ticket-marketplace/callback", kind: "callback",
  body: { type: "none" }, origin: "none",
  rate: { limit: 60, seconds: 60 },
  reason: "Callback OAuth valida state de uso único e sessão de organizador no serviço.",
  response: "preserve",
}, handleGET);
