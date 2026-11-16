import {
  createGuestSessionToken,
  getGuestSessionIdentity,
  setGuestSessionCookie,
} from "@/lib/guest-auth";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import dbConnect from "@/lib/mongodb";
import { backfillGuestAccountRecords } from "@/lib/guest-account";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import GuestAccountDB from "@/models/GuestAccountDB";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const STATE_COOKIE = "conviteplus_google_oauth_state";
const MODE_COOKIE = "conviteplus_google_oauth_mode";
const NEXT_COOKIE = "conviteplus_google_oauth_next";
const VERIFIER_COOKIE = "conviteplus_google_oauth_verifier";

type GoogleTokenInfo = {
  aud?: string;
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
};

function googleProfilePicture(value: string | undefined) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname.endsWith(".googleusercontent.com")
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

function stateMatches(expected: string | undefined, actual: string | null) {
  if (!expected || !actual) return false;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

function safeNextPath(value: string | undefined) {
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

function redirectTo(request: NextRequest, path: string, clearCookies = false) {
  const response = NextResponse.redirect(new URL(path, request.url));
  if (clearCookies) {
    for (const name of [
      STATE_COOKIE,
      MODE_COOKIE,
      NEXT_COOKIE,
      VERIFIER_COOKIE,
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
  return redirectTo(
    request,
    mode === "link"
      ? `/guest/dashboard?googleError=${encodeURIComponent(code)}`
      : `/guest/login?googleError=${encodeURIComponent(code)}`,
    true,
  );
}

export async function GET(request: NextRequest) {
  const mode = request.cookies.get(MODE_COOKIE)?.value === "link" ? "link" : "login";
  const stateCookie = request.cookies.get(STATE_COOKIE)?.value;
  const verifier = request.cookies.get(VERIFIER_COOKIE)?.value;
  const state = request.nextUrl.searchParams.get("state");
  const code = request.nextUrl.searchParams.get("code");
  if (request.nextUrl.searchParams.has("error")) {
    return fail(request, "cancelled", mode);
  }
  if (
    !stateMatches(stateCookie, state) ||
    !code ||
    code.length > 4096 ||
    !verifier ||
    verifier.length > 128
  ) {
    return fail(request, "state", mode);
  }

  try {
    const settings = await getGoogleOAuthSettings();
    if (!settings.enabled) return fail(request, "unavailable", mode);
    const publicUrl = settings.publicAppUrl;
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
      cache: "no-store",
    });
    if (!tokenResponse.ok) {
      console.error("Google OAuth recusou a troca do código:", tokenResponse.status);
      return fail(request, "exchange", mode);
    }
    const tokenData = (await tokenResponse.json()) as { id_token?: string };
    if (!tokenData.id_token || tokenData.id_token.length > 16_384) {
      return fail(request, "identity", mode);
    }

    const infoResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`,
      { cache: "no-store" },
    );
    if (!infoResponse.ok) return fail(request, "identity", mode);
    const identity = (await infoResponse.json()) as GoogleTokenInfo;
    const profilePicture = googleProfilePicture(identity.picture);
    const email = z.email().safeParse(identity.email?.trim().toLowerCase());
    if (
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

    await dbConnect();
    const existingGoogleAccount = await GuestAccountDB.findOne({
      googleSub: identity.sub,
    }).select("+googleSub");
    let account = existingGoogleAccount;
    let accountCreated = false;

    if (mode === "link") {
      const sessionIdentity = getGuestSessionIdentity(request);
      if (!sessionIdentity) return fail(request, "session", mode);
      account = sessionIdentity.accountId
        ? await GuestAccountDB.findById(sessionIdentity.accountId).select("+googleSub")
        : sessionIdentity.phone
          ? await GuestAccountDB.findOne({ phone: sessionIdentity.phone }).select("+googleSub")
          : null;
      if (!account) return fail(request, "account", mode);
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
      if (!account.migratedAt) account.migratedAt = new Date();
      if ((!account.name || account.name === "Convidado") && identity.name) {
        account.name = identity.name.trim().slice(0, 100);
      }
      if (profilePicture) account.googlePicture = profilePicture;
      await account.save();
      await backfillGuestAccountRecords(String(account._id), account.phone);
    } else if (!account) {
      const emailAccount = await GuestAccountDB.findOne({
        email: email.data,
        emailVerified: true,
      }).select("+googleSub");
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
    await backfillGuestAccountRecords(String(account._id), account.phone);
    if (accountCreated && account.email) {
      await sendGuestWelcomeEmail({
        email: account.email,
        name: account.name,
      });
    }
    const destination =
      mode === "link"
        ? "/guest/dashboard?google=linked"
        : safeNextPath(request.cookies.get(NEXT_COOKIE)?.value);
    const response = redirectTo(request, destination, true);
    setGuestSessionCookie(
      response,
      createGuestSessionToken(String(account._id), account.phone),
    );
    return response;
  } catch (error) {
    console.error("Erro no callback de autenticação Google:", error);
    return fail(request, "server", mode);
  }
}
