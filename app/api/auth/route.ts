import {
  AdminAuthConfigurationError,
  authenticateAdmin,
  getAdminSession,
} from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { clearSessionCookie, endSession, issueSession, revokeSubjectSessions } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const LoginSchema = z.object({
  username: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(512),
});

export async function GET(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  return NextResponse.json({ authenticated: true, actorId: actor.id });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = LoginSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ message: "Informe usuário e senha" }, { status: 400 });
  }

  try {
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
      console.error("Não foi possível autenticar o administrador:", error);
      return NextResponse.json(
        { message: "Autenticação do administrador não configurada" },
        { status: 503 },
      );
    }
    console.error("Não foi possível iniciar a sessão administrativa", error);
    return NextResponse.json({ message: "Autenticação indisponível" }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if(request.headers.get("origin")!==request.nextUrl.origin)return NextResponse.json({message:"Origem não autorizada"},{status:403});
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
