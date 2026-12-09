import { withApiContract, logApiError } from "@/shared/http/contract";
import {
  AdminAuthConfigurationError,
  authenticateAdmin,
  getAdminSession,
} from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { clearSessionCookie, endSession, revokeSubjectSessions } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";
import {ipAddress} from "@vercel/functions";
import {createHmac} from "node:crypto";
import {isIP} from "node:net";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import dbConnect from "@/lib/mongodb";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import { adminLoginRetryAfter, clearAdminLoginFailures, recordAdminLoginFailure } from "@/lib/admin-login-throttle";
import { AdminMfaChallengeError, beginAdminMfa, completeAdminMfa, clearAdminMfaChallenge } from "@/lib/admin-mfa";
import { ADMIN_USERNAME_MAX_LENGTH, ADMIN_PASSWORD_MAX_LENGTH } from "@/lib/admin-credentials";

const LoginSchema = z.object({
  action: z.literal("login").optional(),
  username: z.string().trim().min(1).max(ADMIN_USERNAME_MAX_LENGTH),
  password: z.string().min(1).max(ADMIN_PASSWORD_MAX_LENGTH),
}).strict();
const VerificationSchema = z.object({
  action: z.literal("verify"),
  code: z.string().trim().min(6).max(35),
  recoverySaved: z.boolean().optional(),
}).strict();
const AuthenticationSchema = z.union([LoginSchema, VerificationSchema]);

async function handleGET(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  return NextResponse.json({ authenticated: true, actorId: actor.id });
}

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const body=await readSmallJson(request,4096);

  const result = AuthenticationSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ message: "Informe usuário e senha" }, { status: 400 });
  }

  try {
    // Only trust the managed Vercel client-IP boundary. Else use a shared bucket.
    await dbConnect();
    const rawIp=process.env.VERCEL==="1"?ipAddress(request):undefined;
    const secret=process.env.JWT_SECRET??process.env.SETTINGS_ENCRYPTION_KEY??"";
    const subject=rawIp&&isIP(rawIp)&&Buffer.byteLength(secret)>=32?createHmac("sha256",secret).update("admin-login:"+rawIp).digest("hex"):"shared";
    if(!await allowFinancialAction("admin-login-ip",subject,8)||!await allowFinancialAction("admin-login-global","global",60))return NextResponse.json({message:"Muitas tentativas. Aguarde antes de tentar novamente."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
    const retryAfter = await adminLoginRetryAfter(subject);
    if (retryAfter) return NextResponse.json({ message: "Muitas tentativas. Aguarde antes de tentar novamente." }, { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } });
    if (result.data.action === "verify") return await completeAdminMfa(request, result.data.code, result.data.recoverySaved === true);
    const actor = await authenticateAdmin(result.data.username, result.data.password);
    if (!actor) {
      await recordAdminLoginFailure(subject);
      return NextResponse.json(
        { message: "Usuário ou senha inválidos" },
        { status: 401 },
      );
    }

    await clearAdminLoginFailures(subject);
    return await beginAdminMfa(actor.id);
  } catch (error) {
    if (error instanceof AdminMfaChallengeError) {
      return NextResponse.json({ message: "Código inválido, já utilizado ou sessão de verificação expirada. Tente um novo código ou entre novamente." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof AdminAuthConfigurationError) {
      logApiError("/api/auth");
      return NextResponse.json(
        { message: "Autenticação do administrador não configurada" },
        { status: 503 },
      );
    }
    logApiError("/api/auth");
    return NextResponse.json({ message: "Autenticação indisponível" }, { status: 503 });
  }
}

async function handleDELETE(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const response = NextResponse.json({ authenticated: false },{headers:{"Cache-Control":"private, no-store"}});
  if (request.nextUrl.searchParams.get("scope") === "all") {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
    await revokeSubjectSessions("admin", actor.id);
    await recordAudit({ actorId: actor.id, role: "admin", resourceId: actor.id, action: "session.revoke_all" });
    clearSessionCookie(response, "admin");
  } else {
    await endSession(request, response, "admin");
  }
  clearAdminMfaChallenge(response);
  return response;
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/auth",
  kind: "private",
  authorize: async (request) => { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" },
  origin: "none",
  rate: { limit: 120, seconds: 60 }
}, handleGET);

export const POST = withApiContract({
  method: "POST",
  route: "/api/auth",
  kind: "public",
  body: { type: "json", maxBytes: 4096 },
  origin: "same-origin",
  rate: "handler",
  reason: "authenticateAdmin validates credentials after admin-login-ip/admin-login-global atomic rate guards; password-bound MFA challenges require a one-time TOTP or recovery rotation before transactional session issue and audit."
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE",
  route: "/api/auth",
  kind: "public",
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handleDELETE);
