import { withApiContract, logApiError } from "@/shared/http/contract";
import {
  AdminAuthConfigurationError,
  authenticateAdmin,
  getAdminSession,
} from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { clearSessionCookie, endSession, issueSession, revokeSubjectSessions } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";
import {ipAddress} from "@vercel/functions";
import {createHmac} from "node:crypto";
import {isIP} from "node:net";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import dbConnect from "@/lib/mongodb";
import {sameOrigin} from "@/lib/ticketing/same-origin";

const LoginSchema = z.object({
  username: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(512),
}).strict();

async function handleGET(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  return NextResponse.json({ authenticated: true, actorId: actor.id });
}

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const body=await readSmallJson(request,4096);

  const result = LoginSchema.safeParse(body);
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
    const actor = await authenticateAdmin(result.data.username, result.data.password);
    if (!actor) {
      return NextResponse.json(
        { message: "Usuário ou senha inválidos" },
        { status: 401 },
      );
    }

    const response = NextResponse.json({ authenticated: true });
    await recordAudit({ actorId: actor.id, role: "admin", resourceId: actor.id, action: "session.login" });
    await issueSession(response, "admin", actor.id);
    return response;
  } catch (error) {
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
  reason: "authenticateAdmin validates credentials after admin-login-ip/admin-login-global atomic rate guards; session issue and audit remain in handler."
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE",
  route: "/api/auth",
  kind: "public",
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handleDELETE);
