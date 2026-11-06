import { getGuestSessionPhone } from "@/lib/guest-auth";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { PhoneSchema } from "@/lib/phone";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const STATE_COOKIE = "conviteplus_google_oauth_state";
const MODE_COOKIE = "conviteplus_google_oauth_mode";
const PHONE_COOKIE = "conviteplus_google_oauth_phone";
const NEXT_COOKIE = "conviteplus_google_oauth_next";
const VERIFIER_COOKIE = "conviteplus_google_oauth_verifier";
const STATE_MAX_AGE = 10 * 60;

function safeNextPath(value: string | null) {
  if (!value || value.length > 2048) return "/guest/dashboard";
  try {
    const target = new URL(value, "https://conviteplus.invalid");
    if (target.origin !== "https://conviteplus.invalid") {
      return "/guest/dashboard";
    }
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/guest/dashboard";
  }
}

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

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  const phone = request.nextUrl.searchParams.get("phone") ?? "";
  const safePhone = phone ? PhoneSchema.safeParse(phone) : null;
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (mode === "link" && !getGuestSessionPhone(request)) {
    return NextResponse.redirect(new URL("/guest/login", request.url));
  }
  if (phone && !safePhone?.success) {
    return NextResponse.redirect(
      new URL("/guest/login?googleError=phone_invalid", request.url),
    );
  }

  try {
    const settings = await getGoogleOAuthSettings();
    if (!settings.enabled) {
      return NextResponse.redirect(
        new URL("/guest/login?googleError=unavailable", request.url),
      );
    }
    const publicUrl = process.env.PUBLIC_APP_URL;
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

    const response = NextResponse.redirect(authorizationUrl);
    setFlowCookie(response, STATE_COOKIE, state);
    setFlowCookie(response, MODE_COOKIE, mode);
    setFlowCookie(response, PHONE_COOKIE, safePhone?.success ? safePhone.data : "");
    setFlowCookie(response, NEXT_COOKIE, nextPath);
    setFlowCookie(response, VERIFIER_COOKIE, verifier);
    return response;
  } catch (error) {
    console.error("Não foi possível iniciar o Google OAuth:", error);
    return NextResponse.redirect(
      new URL(
        mode === "link"
          ? "/guest/dashboard?googleError=configuration"
          : "/guest/login?googleError=configuration",
        request.url,
      ),
    );
  }
}
