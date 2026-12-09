import { withApiContract, logApiError } from "@/shared/http/contract";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { NextRequest, NextResponse } from "next/server";
import { googleOrganizerOrigin } from "@/lib/google-organizer-origin";
import { ORGANIZER_GOOGLE_NONCE, createOrganizerGoogleChallenge, nonceCookieOptions } from "@/lib/google-organizer-one-tap";

async function handleGET(request: NextRequest) {
  try {
    const settings = await getGoogleOAuthSettings();
    if (request.nextUrl.searchParams.get("mode") !== "organizer") {
      return NextResponse.json({ enabled: settings.enabled, clientId: settings.enabled ? settings.clientId : "" }, { headers: { "Cache-Control": "no-store" } });
    }
    const allowed = settings.enabled && googleOrganizerOrigin(settings.publicAppUrl, request.nextUrl.origin) === request.nextUrl.origin;
    const nonce = allowed && request.method === "GET" ? await createOrganizerGoogleChallenge(settings.clientId, request.nextUrl.origin) : "";
    const response = NextResponse.json({ enabled: settings.enabled, oneTapAvailable: Boolean(nonce), clientId: nonce ? settings.clientId : "", nonce }, { headers: { "Cache-Control": "no-store" } });
    if (nonce) response.cookies.set(ORGANIZER_GOOGLE_NONCE, nonce, nonceCookieOptions);
    return response;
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
