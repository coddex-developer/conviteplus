import { withApiContract, logApiError } from "@/shared/http/contract";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { NextResponse } from "next/server";

async function handleGET() {
  try {
    const settings = await getGoogleOAuthSettings();
    return NextResponse.json(
      { enabled: settings.enabled, clientId: settings.enabled ? settings.clientId : "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    logApiError("/api/guest/auth/google/options");
    return NextResponse.json(
      { message: "Não foi possível consultar a autenticação Google" },
      { status: 503 },
    );
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/auth/google/options",
  kind: "public",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 }
}, handleGET);
