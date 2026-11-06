import {
  AdminAuthConfigurationError,
  adminAuthorizationError,
  clearAdminSessionCookie,
  createAdminSessionToken,
  setAdminSessionCookie,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const LoginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  return NextResponse.json({ authenticated: true });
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
    if (!verifyAdminCredentials(result.data.username, result.data.password)) {
      return NextResponse.json(
        { message: "Usuário ou senha inválidos" },
        { status: 401 },
      );
    }

    const response = NextResponse.json({ authenticated: true });
    setAdminSessionCookie(response, createAdminSessionToken());
    return response;
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) {
      console.error("Não foi possível autenticar o administrador:", error);
      return NextResponse.json(
        { message: "Autenticação do administrador não configurada" },
        { status: 503 },
      );
    }
    throw error;
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  clearAdminSessionCookie(response);
  return response;
}
