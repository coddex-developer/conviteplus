import { googleEmailIsAuthoritative } from "@/lib/google-email-authority";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { consumeGoogleOAuthFlow } from "@/lib/google-oauth-flow";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import { safeGuestReturnTo, safeOrganizerReturnTo } from "@/lib/guest-login";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { googleOrganizerOrigin } from "@/lib/google-organizer-origin";
import dbConnect from "@/lib/mongodb";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { issueSession } from "@/lib/session";
import { issueSuspendedSession } from "@/lib/suspended-session";
import { authenticateGoogleOrganizer } from "@/lib/organizer-google";
import { googleProfileName, googleProfilePicture } from "@/lib/google-profile";
import * as z from "zod";

const STATE_COOKIE = "conviteplus_google_oauth_state";
const MODE_COOKIE = "conviteplus_google_oauth_mode";
const NEXT_COOKIE = "conviteplus_google_oauth_next";
const VERIFIER_COOKIE = "conviteplus_google_oauth_verifier";
const LINK_SESSION_COOKIE = "conviteplus_google_oauth_link_session";
const REVISION_COOKIE = "conviteplus_google_oauth_revision";
const TEST_PROOF_COOKIE = "conviteplus_google_oauth_test_proof";

type GoogleTokenInfo = {
  exp?: string | number;
  aud?: string;
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  hd?: string;
  picture?: string;
};

async function readOrganizerProfile(identity: GoogleTokenInfo, accessToken?: string) {
  const name = googleProfileName(identity.name);
  const picture = googleProfilePicture(identity.picture);
  if ((name && picture) || !accessToken) return { name, picture };

  try {
    const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
    if (response.ok) {
      const profile = await response.json() as Pick<GoogleTokenInfo, "sub" | "name" | "picture">;
      if (profile.sub === identity.sub) {
        return { name: name || googleProfileName(profile.name), picture: picture || googleProfilePicture(profile.picture) };
      }
    }
  } catch {
    // O perfil é complementar à identidade já validada para entrar.
  }
  return { name, picture };
}

function stateMatches(expected: string | undefined, actual: string | null) {
  if (!expected || !actual || !/^[A-Za-z0-9_-]{43}$/.test(expected) || !/^[A-Za-z0-9_-]{43}$/.test(actual)) return false;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

function redirectTo(request: NextRequest, path: string, clearCookies = false) {
  const response = NextResponse.redirect(new URL(path, request.url));
  if (clearCookies) {
    for (const name of [
      STATE_COOKIE,
      MODE_COOKIE,
      NEXT_COOKIE,
      VERIFIER_COOKIE,
      LINK_SESSION_COOKIE,
      REVISION_COOKIE,
      TEST_PROOF_COOKIE,
    ]) {
      response.cookies.set(name, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    }
  }
  return response;
}

function fail(request: NextRequest, code: string, mode: string) {
  if (code === "account_suspended" && (mode === "organizer" || mode !== "link" && mode !== "test")) return redirectTo(request, "/conta/suspensa?tipo=" + (mode === "organizer" ? "organizer" : "guest"), true);
  return redirectTo(
    request,
    mode === "test" ? "/admin/configuracoes/oauth?teste=falha"
      : mode === "organizer" ? "/entrar?" + new URLSearchParams({ googleError: code, next: safeOrganizerReturnTo(request.cookies.get(NEXT_COOKIE)?.value) })
      : mode === "link"
      ? `/convidado?googleError=${encodeURIComponent(code)}`
      : `/convidado/entrar?googleError=${encodeURIComponent(code)}`,
    true,
  );
}

async function handleGET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");
  const savedMode = request.cookies.get(MODE_COOKIE)?.value;
  const fallbackMode = savedMode === "test" || savedMode === "link" || savedMode === "organizer" ? savedMode : "login";
  const stateCookie = request.cookies.get(STATE_COOKIE)?.value;
  // Check browser possession before consuming the durable, single-use flow.
  if (!stateMatches(stateCookie, state) || request.nextUrl.searchParams.getAll("state").length !== 1) {
    return fail(request, "state", fallbackMode);
  }
  let stateFlow: Awaited<ReturnType<typeof consumeGoogleOAuthFlow>>;
  try { stateFlow = await consumeGoogleOAuthFlow(state!); }
  catch { logApiError("/api/guest/auth/google/callback:consume_flow"); return fail(request, "flow_configuration", fallbackMode); }
  if (!stateFlow) return fail(request, "state", fallbackMode);
  const mode = stateFlow.mode;
  const verifier = stateFlow.verifier;
  const code = request.nextUrl.searchParams.get("code");
  if (request.nextUrl.searchParams.has("error")) return fail(request, "cancelled", mode);
  if (!code || request.nextUrl.searchParams.getAll("code").length !== 1 || code.length > 4096 || !verifier || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) {
    return fail(request, "state", mode);
  }

  let stage = "load_settings";
  try {
    const revision = stateFlow.revision;
    if (mode === "test" && !revision) {
      return fail(request, "state", mode);
    }
    const settings = await getGoogleOAuthSettings(false, revision, mode === "test");
    if (!settings.enabled) return fail(request, "unavailable", mode);
    const publicUrl = mode === "organizer" ? googleOrganizerOrigin(settings.publicAppUrl, request.nextUrl.origin) : settings.publicAppUrl;
    if (!publicUrl) throw new Error("PUBLIC_APP_URL não está configurada");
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

    stage = "exchange";
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!tokenResponse.ok) {
      logApiError("/api/guest/auth/google/callback:exchange");
      return fail(request, "exchange", mode);
    }
    const tokenData = (await tokenResponse.json()) as { id_token?: string; access_token?: string };
    if (!tokenData.id_token || tokenData.id_token.length > 16_384) {
      return fail(request, "identity", mode);
    }

    stage = "identity";
    const infoResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`,
      { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) },
    );
    if (!infoResponse.ok) return fail(request, "identity", mode);
    const identity = (await infoResponse.json()) as GoogleTokenInfo;
    const profilePicture = googleProfilePicture(identity.picture);
    const email = z.email().safeParse(identity.email?.trim().toLowerCase());
    if (
      !Number.isFinite(Number(identity.exp)) || Number(identity.exp) * 1000 <= Date.now() ||
      identity.aud !== settings.clientId ||
      (identity.iss !== "accounts.google.com" &&
        identity.iss !== "https://accounts.google.com") ||
      typeof identity.sub !== "string" ||
      identity.sub.length < 1 ||
      identity.sub.length > 255 ||
      (identity.email_verified !== true &&
        identity.email_verified !== "true") ||
      !email.success
    ) {
      return fail(request, "identity", mode);
    }

    stage = "account";
    await dbConnect();
    if (mode === "test") {
      const result = await OAuthRevisionDB.updateOne({ _id: settings.revision, revokedAt: null }, { $set: { testedAt: new Date() } });
      return redirectTo(request, result.matchedCount ? "/admin/configuracoes/oauth?teste=ok" : "/admin/configuracoes/oauth?teste=falha", true);
    }
    if (mode === "organizer") {
      const profile = await readOrganizerProfile(identity, tokenData.access_token);
      const scope = await authenticateGoogleOrganizer({
        sub: identity.sub, email: email.data, ...profile, hd: identity.hd,
      });
      if (!scope) {
        const authoritative = email.data.endsWith("@gmail.com") || (typeof identity.hd === "string" && identity.hd.toLowerCase() === email.data.split("@")[1]);
        const suspended = await UserDB.exists({ role: "organizer", login: email.data, active: false, emailVerifiedAt: { $type: "date" },
          $or: [{ googleSub: identity.sub }, ...(authoritative ? [{ googleSub: { $exists: false } }, { googleSub: null }] : [])] });
        const response = fail(request, suspended ? "account_suspended" : "organizer_account", mode);
        if (suspended) await issueSuspendedSession(response, "organizer", suspended._id);
        return response;
      }
      const response = redirectTo(request, safeOrganizerReturnTo(stateFlow.nextPath), true);
      await issueSession(response, "organizer", scope.userId, scope.organizationId);
      try { const { flushOutboxSoon } = await import("@/lib/notifications/flush"); flushOutboxSoon(3); } catch {}
      return response;
    }
    const existingGoogleAccount = await GuestAccountDB.findOne({
      googleSub: identity.sub,
    }).select("+googleSub");
    if (mode !== "link" && existingGoogleAccount?.active === false) {
      const response = fail(request, "account_suspended", mode);
      if (existingGoogleAccount.emailVerified === true) await issueSuspendedSession(response, "guest", String(existingGoogleAccount._id));
      return response;
    }
    let account = existingGoogleAccount;
    let accountCreated = false;

    if (mode === "link") {
      const sessionIdentity = await getGuestSessionIdentity(request);
      const expectedLinkSession = stateFlow.linkSessionId;
      if (!sessionIdentity || sessionIdentity.sessionId !== expectedLinkSession) {
        return fail(request, "session", mode);
      }
      account = await GuestAccountDB.findById(sessionIdentity.accountId).select("+googleSub");
      if (!account) return fail(request, "account", mode);
      if (!googleEmailIsAuthoritative(email.data, identity.hd) && (!account.emailVerified || account.email !== email.data)) return fail(request, "verify_email", mode);
      if (
        existingGoogleAccount &&
        String(existingGoogleAccount._id) !== String(account._id)
      ) {
        return fail(request, "already_linked", mode);
      }
      if (account.googleSub && account.googleSub !== identity.sub) {
        return fail(request, "already_linked", mode);
      }
      const emailOwner = await GuestAccountDB.findOne({
        email: email.data,
        _id: { $ne: account._id },
      }).select("_id");
      if (emailOwner) return fail(request, "email_in_use", mode);
      account.googleSub = identity.sub;
      account.email = email.data;
      account.emailVerified = true;
      account.pendingEmail = undefined;
      if (!account.migratedAt) account.migratedAt = new Date();
      if ((!account.name || account.name === "Convidado") && identity.name) {
        account.name = identity.name.trim().slice(0, 100);
      }
      if (profilePicture) account.googlePicture = profilePicture;
      await account.save();
    } else if (!account) {
      if (!googleEmailIsAuthoritative(email.data, identity.hd)) return fail(request, "verify_email", mode);
      const emailAccount = await GuestAccountDB.findOne({
        email: email.data,
        emailVerified: true,
      }).select("+googleSub");
      if (emailAccount?.active === false) {
        const response = fail(request, "account_suspended", mode);
        if (!emailAccount.googleSub || emailAccount.googleSub === identity.sub) await issueSuspendedSession(response, "guest", String(emailAccount._id));
        return response;
      }
      if (emailAccount) {
        if (emailAccount.googleSub && emailAccount.googleSub !== identity.sub) {
          return fail(request, "email_in_use", mode);
        }
        emailAccount.googleSub = identity.sub;
        if (!emailAccount.migratedAt) emailAccount.migratedAt = new Date();
        if (
          (!emailAccount.name || emailAccount.name === "Convidado") &&
          identity.name
        ) {
          emailAccount.name = identity.name.trim().slice(0, 100);
        }
        if (profilePicture) emailAccount.googlePicture = profilePicture;
        await emailAccount.save();
        account = emailAccount;
      } else {
        account = await GuestAccountDB.create({
          name: identity.name?.trim().slice(0, 100) ?? "",
          email: email.data,
          emailVerified: true,
          googleSub: identity.sub,
          googlePicture: profilePicture,
          migratedAt: new Date(),
        });
        accountCreated = true;
      }
    }

    if (!account) return fail(request, "account", mode);
    if (mode !== "link") {
      if ((!account.name || account.name === "Convidado") && identity.name) {
        account.name = identity.name.trim().slice(0, 100);
      }
      if (profilePicture && account.googlePicture !== profilePicture) {
        account.googlePicture = profilePicture;
      }
      await account.save();
    }
    if (accountCreated && account.email) {
      await sendGuestWelcomeEmail({
        email: account.email,
        name: account.name,
      });
    }
    const destination =
      mode === "link"
        ? "/convidado?google=linked"
        : safeGuestReturnTo(stateFlow.nextPath);
    const response = redirectTo(request, destination, true);
    if (mode !== "link") await issueSession(response, "guest", String(account._id));
    return response;
  } catch {
    logApiError("/api/guest/auth/google/callback:" + stage);
    return fail(request, stage === "load_settings" ? "configuration" : stage === "exchange" ? "exchange" : stage === "identity" ? "identity" : "server", mode);
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/auth/google/callback",
  kind: "callback",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 },
  response: "preserve"
}, handleGET);
