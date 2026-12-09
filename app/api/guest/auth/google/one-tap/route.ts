import { googleEmailIsAuthoritative } from "@/lib/google-email-authority";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { safeGuestReturnTo, safeOrganizerReturnTo } from "@/lib/guest-login";
import { googleOrganizerOrigin } from "@/lib/google-organizer-origin";
import { ORGANIZER_GOOGLE_NONCE, nonceCookieOptions, verifyOrganizerGoogleToken } from "@/lib/google-organizer-one-tap";
import { authenticateGoogleOrganizer } from "@/lib/organizer-google";
import { googleProfileName } from "@/lib/google-profile";
import { googleProfilePicture } from "@/lib/google-profile";
import dbConnect from "@/lib/mongodb";
import { issueSession } from "@/lib/session";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import GuestAccountDB from "@/models/GuestAccountDB";

const Body = z.object({
  credential: z.string().min(20).max(16_384),
  next: z.string().max(2048).optional(),
  mode: z.enum(["login", "organizer"]).default("login"),
}).strict();

async function handlePOST(request: NextRequest) {
  const settings = await getGoogleOAuthSettings();
  if (!settings.enabled) {
    return NextResponse.json({ message: "A autenticação Google está indisponível." }, { status: 503 });
  }
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || origin !== request.nextUrl.origin || (site !== null && site !== "same-origin")) {
    return NextResponse.json({ message: "Origem inválida." }, { status: 403 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Credencial Google inválida." }, { status: 400 });
  }
  const allowedOrigin = parsed.data.mode === "organizer" ? googleOrganizerOrigin(settings.publicAppUrl, request.nextUrl.origin) : (settings.publicAppUrl ? new URL(settings.publicAppUrl).origin : request.nextUrl.origin);
  if (origin !== allowedOrigin) return NextResponse.json({ message: "Origem Google não autorizada para este ambiente." }, { status: 403 });
  try {
    if (parsed.data.mode === "organizer") {
      let identity;
      try { identity = await verifyOrganizerGoogleToken(parsed.data.credential, settings.clientId, origin, request.cookies.get(ORGANIZER_GOOGLE_NONCE)?.value); }
      catch { return NextResponse.json({ code: "GOOGLE_CHALLENGE_INVALID", message: "A verificação Google expirou ou não pôde ser validada. Atualize a página e tente novamente." }, { status: 401 }); }
      const email = z.email().safeParse(typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "");
      if (!email.success || typeof identity.sub !== "string" || !identity.sub || identity.sub.length > 255 || identity.email_verified !== true) {
        return NextResponse.json({ message: "O Google não confirmou sua identidade." }, { status: 401 });
      }
      await dbConnect();
      const scope = await authenticateGoogleOrganizer({ sub: identity.sub, email: email.data, name: googleProfileName(identity.name), picture: googleProfilePicture(identity.picture), hd: typeof identity.hd === "string" ? identity.hd : undefined });
      if (!scope) return NextResponse.json({ code: "ORGANIZER_ACCOUNT", message: "Não foi possível entrar como organizador com esta conta. Use uma conta elegível ou o código por e-mail." }, { status: 403 });
      const response = NextResponse.json({ authenticated: true, next: safeOrganizerReturnTo(parsed.data.next) });
      response.cookies.set(ORGANIZER_GOOGLE_NONCE, "", { ...nonceCookieOptions, maxAge: 0 });
      await issueSession(response, "organizer", scope.userId, scope.organizationId);
      return response;
    }
    const tokenResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`,
      { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) },
    );
    if (!tokenResponse.ok) {
      return NextResponse.json({ message: "Não foi possível validar a credencial Google." }, { status: 401 });
    }
    const identity = await tokenResponse.json() as {
      aud?: string; iss?: string; exp?: string; sub?: string; email?: string; hd?: string;
      email_verified?: string | boolean; name?: string; picture?: string;
    };
    const email = z.email().safeParse(identity.email?.trim().toLowerCase());
    const expiresAt = Number(identity.exp);
    if (
      identity.aud !== settings.clientId ||
      (identity.iss !== "accounts.google.com" && identity.iss !== "https://accounts.google.com") ||
      !Number.isFinite(expiresAt) || expiresAt * 1000 <= Date.now() ||
      !identity.sub || identity.sub.length > 255 ||
      (identity.email_verified !== true && identity.email_verified !== "true") ||
      !email.success
    ) {
      return NextResponse.json({ message: "A credencial Google não pertence a esta aplicação." }, { status: 401 });
    }

    await dbConnect();
    let account = await GuestAccountDB.findOne({ googleSub: identity.sub }).select("+googleSub");
    if (account?.active === false) {
      return NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
    }
    let created = false;
    if (!account) {
      if (!googleEmailIsAuthoritative(email.data, identity.hd)) {
        return NextResponse.json({ code: "EMAIL_VERIFICATION_REQUIRED", message: "Entre primeiro com um código enviado ao seu e-mail. Depois, vincule o Google nas configurações da conta." }, { status: 401 });
      }
      const emailAccount = await GuestAccountDB.findOne({ email: email.data, emailVerified: true })
        .select("+googleSub");
      if (emailAccount?.active === false) {
        return NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
      }
      if (emailAccount?.googleSub && emailAccount.googleSub !== identity.sub) {
        return NextResponse.json({ message: "Este e-mail já está vinculado a outra conta Google." }, { status: 409 });
      }
      account = emailAccount;
      if (account) {
        account.googleSub = identity.sub;
      } else {
        account = await GuestAccountDB.create({
          name: identity.name?.trim().slice(0, 100) ?? "",
          email: email.data,
          emailVerified: true,
          googleSub: identity.sub,
          migratedAt: new Date(),
        });
        created = true;
      }
    }
    if (!account) {
      return NextResponse.json({ message: "Não foi possível iniciar a conta do convidado." }, { status: 500 });
    }
    if ((!account.name || account.name === "Convidado") && identity.name) {
      account.name = identity.name.trim().slice(0, 100);
    }
    const picture = googleProfilePicture(identity.picture);
    if (picture) account.googlePicture = picture;
    await account.save();
    if (created && account.email) {
      await sendGuestWelcomeEmail({ email: account.email, name: account.name });
    }
    const response = NextResponse.json({
      authenticated: true,
      next: safeGuestReturnTo(parsed.data.next),
      name: account.name || "Convidado",
    }, { headers: { "Cache-Control": "no-store" } });
    await issueSession(response, "guest", String(account._id));
    return response;
  } catch {
    logApiError("/api/guest/auth/google/one-tap");
    return NextResponse.json({ message: "Não foi possível concluir a autenticação." }, { status: 502 });
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/auth/google/one-tap",
  kind: "public",
  body: { type: "json", maxBytes: 32768 },
  origin: "handler",
  reason: "The handler validates the configured Google OAuth public origin and Sec-Fetch-Site before token verification; the shared public rate guard runs first.",
  rate: { limit: 20, seconds: 60 }
}, handlePOST);
