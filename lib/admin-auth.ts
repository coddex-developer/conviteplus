import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "conviteplus_admin_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 8;
const SESSION_ISSUER = "conviteplus";

type AdminSession = {
  sub: "admin";
  role: "admin";
  iss: typeof SESSION_ISSUER;
  iat: number;
  exp: number;
};

export class AdminAuthConfigurationError extends Error {}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new AdminAuthConfigurationError(
      "JWT_SECRET deve conter pelo menos 32 bytes",
    );
  }
  return secret;
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function signatureFor(input: string, secret: string) {
  return createHmac("sha256", secret).update(input).digest("base64url");
}

export function verifyAdminCredentials(username: string, password: string) {
  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUsername || !expectedPassword) {
    throw new AdminAuthConfigurationError(
      "ADMIN_USERNAME e ADMIN_PASSWORD precisam ser definidos",
    );
  }
  return (
    safeEqual(username, expectedUsername) &&
    safeEqual(password, expectedPassword)
  );
}

export function createAdminSessionToken() {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSession = {
    sub: "admin",
    role: "admin",
    iss: SESSION_ISSUER,
    iat: now,
    exp: now + SESSION_DURATION_SECONDS,
  };
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const unsignedToken = `${header}.${body}`;
  return `${unsignedToken}.${signatureFor(unsignedToken, getJwtSecret())}`;
}

function isAdminSessionTokenValid(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [headerPart, payloadPart, signature] = parts;
  let header: unknown;
  let payload: unknown;

  try {
    header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8"));
    payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8"),
    );
  } catch {
    return false;
  }

  if (
    typeof header !== "object" ||
    header === null ||
    !("alg" in header) ||
    header.alg !== "HS256" ||
    !("typ" in header) ||
    header.typ !== "JWT" ||
    typeof payload !== "object" ||
    payload === null
  ) {
    return false;
  }

  const session = payload as Partial<AdminSession>;
  if (
    session.sub !== "admin" ||
    session.role !== "admin" ||
    session.iss !== SESSION_ISSUER ||
    typeof session.exp !== "number" ||
    session.exp <= Math.floor(Date.now() / 1000)
  ) {
    return false;
  }

  const expectedSignature = Buffer.from(
    signatureFor(`${headerPart}.${payloadPart}`, getJwtSecret()),
  );
  const actualSignature = Buffer.from(signature);
  return (
    expectedSignature.length === actualSignature.length &&
    timingSafeEqual(expectedSignature, actualSignature)
  );
}

export async function hasValidAdminSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;

  try {
    return isAdminSessionTokenValid(token);
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) return false;
    throw error;
  }
}

export function adminAuthorizationError(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  }

  try {
    if (isAdminSessionTokenValid(token)) return null;
    return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) {
      console.error("Configuração de autenticação inválida:", error);
      return NextResponse.json(
        { message: "Autenticação do administrador não configurada" },
        { status: 503 },
      );
    }
    throw error;
  }
}

export function setAdminSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export function clearAdminSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}
