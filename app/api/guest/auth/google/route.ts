import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import { safeGuestReturnTo, safeOrganizerReturnTo } from "@/lib/guest-login";
import { googleOrganizerOrigin } from "@/lib/google-organizer-origin";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { createGoogleOAuthFlow, type GoogleOAuthFlowMode } from "@/lib/google-oauth-flow";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const STATE_COOKIE = "conviteplus_google_oauth_state";
const MODE_COOKIE = "conviteplus_google_oauth_mode";
const NEXT_COOKIE = "conviteplus_google_oauth_next";
const VERIFIER_COOKIE = "conviteplus_google_oauth_verifier";
const LINK_SESSION_COOKIE = "conviteplus_google_oauth_link_session";
const REVISION_COOKIE = "conviteplus_google_oauth_revision";
const STATE_MAX_AGE = 10 * 60;

function setFlowCookie(
  response: NextResponse,
  name: string,
  value: string,
) {
  response.cookies.set(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: STATE_MAX_AGE,
  });
}

async function handleGET(request: NextRequest) {
  const requestedMode = request.nextUrl.searchParams.get("mode");
  const mode = requestedMode === "test" || requestedMode === "link" || requestedMode === "organizer" ? requestedMode : "login";
  const next = request.nextUrl.searchParams.get("next") ?? undefined;
  const nextPath = mode === "organizer" ? safeOrganizerReturnTo(next) : safeGuestReturnTo(next);
  const organizerError = (code: string) => "/entrar?" + new URLSearchParams({ googleError: code, next: nextPath });

  let stage = "load_settings";
  try {
    const linkSession = mode === "link" ? await getGuestSessionIdentity(request) : null;
    if (mode === "link" && !linkSession) {
      return NextResponse.redirect(new URL("/convidado/entrar", request.url));
    }
    if (mode === "test" && !(await getAdminSession(request))) {
      return NextResponse.redirect(new URL("/admin/entrar", request.url));
    }
    const revision = mode === "test" ? request.nextUrl.searchParams.get("revision") ?? "" : undefined;
    const settings = await getGoogleOAuthSettings(false, revision, mode === "test");
    if (!settings.enabled) {
      return NextResponse.redirect(
        new URL(mode === "test" ? "/admin/configuracoes/oauth?teste=falha" : mode === "organizer" ? organizerError("unavailable") : "/convidado/entrar?googleError=unavailable", request.url),
      );
    }
    stage = "validate_public_origin";
    const publicUrl = mode === "organizer" ? googleOrganizerOrigin(settings.publicAppUrl, request.nextUrl.origin) : settings.publicAppUrl;
    if (!publicUrl) {
      throw new Error("PUBLIC_APP_URL não está configurada");
    }
    const publicOrigin = new URL(publicUrl);
    if (
      publicOrigin.protocol !== "https:" &&
      publicOrigin.hostname !== "localhost" &&
      publicOrigin.hostname !== "127.0.0.1"
    ) {
      throw new Error("PUBLIC_APP_URL deve usar HTTPS");
    }
    // The flow cookie and callback must share an origin. Start there before issuing state.
    if (request.nextUrl.origin !== publicOrigin.origin) {
      const canonicalStart = new URL("/api/guest/auth/google", publicOrigin);
      canonicalStart.searchParams.set("mode", mode);
      canonicalStart.searchParams.set("next", nextPath);
      if (revision) canonicalStart.searchParams.set("revision", revision);
      return NextResponse.redirect(canonicalStart);
    }
    const redirectUri = new URL(
      "/api/guest/auth/google/callback",
      publicOrigin,
    ).toString();
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256")
      .update(verifier)
      .digest("base64url");
    const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorizationUrl.search = new URLSearchParams({
      client_id: settings.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();

    stage = "persist_flow";
    await createGoogleOAuthFlow({
      state,
      mode: mode as GoogleOAuthFlowMode,
      nextPath,
      verifier,
      linkSessionId: linkSession?.sessionId,
      revision: settings.revision,
      expiresInSeconds: STATE_MAX_AGE,
    });

    stage = "create_redirect";
    const response = NextResponse.redirect(authorizationUrl);
    setFlowCookie(response, STATE_COOKIE, state);
    setFlowCookie(response, MODE_COOKIE, mode);
    setFlowCookie(response, NEXT_COOKIE, nextPath);
    setFlowCookie(response, VERIFIER_COOKIE, verifier);
    setFlowCookie(response, LINK_SESSION_COOKIE, linkSession?.sessionId ?? "");
    setFlowCookie(response, REVISION_COOKIE, settings.revision);
    return response;
  } catch {
    logApiError("/api/guest/auth/google:" + stage);
    return NextResponse.redirect(
      new URL(
        mode === "test" ? "/admin/configuracoes/oauth?teste=falha"
          : mode === "organizer" ? organizerError(stage === "persist_flow" ? "flow_configuration" : "configuration")
          : mode === "link"
          ? "/convidado?googleError=configuration"
          : "/convidado/entrar?googleError=configuration",
        request.url,
      ),
    );
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/auth/google",
  kind: "callback",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 },
  response: "preserve"
}, handleGET);
