import { googleEmailIsAuthoritative } from "@/lib/google-email-authority";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { safeGuestReturnTo } from "@/lib/guest-login";
import { googleProfilePicture } from "@/lib/google-profile";
import dbConnect from "@/lib/mongodb";
import { issueSession } from "@/lib/session";
import { issueSuspendedSession } from "@/lib/suspended-session";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import GuestAccountDB from "@/models/GuestAccountDB";

const Body = z.object({
  credential: z.string().min(20).max(16_384),
  next: z.string().max(2048).optional(),
}).strict();

async function handlePOST(request: NextRequest) {
  const settings = await getGoogleOAuthSettings();
  if (!settings.enabled) {
    return NextResponse.json({ message: "A autenticação Google está indisponível." }, { status: 503 });
  }
  const origin = request.headers.get("origin");
  const allowedOrigin = settings.publicAppUrl ? new URL(settings.publicAppUrl).origin : request.nextUrl.origin;
  const site = request.headers.get("sec-fetch-site");
  if (!origin || origin !== allowedOrigin || (site !== null && site !== "same-origin")) {
    return NextResponse.json({ message: "Origem inválida." }, { status: 403 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Credencial Google inválida." }, { status: 400 });
  }
  try {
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
      const response = NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
      if (account.emailVerified === true) await issueSuspendedSession(response, "guest", String(account._id));
      return response;
    }
    let created = false;
    if (!account) {
      if (!googleEmailIsAuthoritative(email.data, identity.hd)) {
        return NextResponse.json({ code: "EMAIL_VERIFICATION_REQUIRED", message: "Entre primeiro com um código enviado ao seu e-mail. Depois, vincule o Google nas configurações da conta." }, { status: 401 });
      }
      const emailAccount = await GuestAccountDB.findOne({ email: email.data, emailVerified: true })
        .select("+googleSub");
      if (emailAccount?.active === false) {
        const response = NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
        if (!emailAccount.googleSub || emailAccount.googleSub === identity.sub) await issueSuspendedSession(response, "guest", String(emailAccount._id));
        return response;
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
