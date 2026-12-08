import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { completeSellerOAuth, marketplaceSettings } from "@/lib/ticketing/marketplace";
export async function GET(request: NextRequest) {
  const settings = (await marketplaceSettings());
  if (!settings) return new NextResponse(null, { status: 404 });
  const scope = await getOrganizerScope(request);
  const ok = scope && await completeSellerOAuth(scope, request.nextUrl.searchParams.get("code") ?? "", request.nextUrl.searchParams.get("state") ?? "").catch(() => false);
  return NextResponse.redirect(new URL("/organizador/ingressos/recebimentos?status=" + (ok ? "conectado" : "erro"), settings.origin));
}
