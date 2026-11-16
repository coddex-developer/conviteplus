import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "conviteplus_guest_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 8;
const SESSION_ISSUER = "conviteplus";

type GuestSession = {
  sub: string;
  phone?: string;
  email?: string;
  role: "guest";
  iss: typeof SESSION_ISSUER;
  iat: number;
  exp: number;
};

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 bytes");
  }
  return secret;
}

function signatureFor(input: string) {
  return createHmac("sha256", getJwtSecret()).update(input).digest("base64url");
}

export function createGuestSessionToken(
  accountId: string,
  phone?: string | null,
  email?: string | null,
) {
  const now = Math.floor(Date.now() / 1000);
  const payload: GuestSession = {
    sub: accountId,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    role: "guest",
    iss: SESSION_ISSUER,
    iat: now,
    exp: now + SESSION_DURATION_SECONDS,
  };
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const unsignedToken = `${header}.${body}`;
  return `${unsignedToken}.${signatureFor(unsignedToken)}`;
}

type GuestSessionIdentity = {
  accountId: string | null;
  phone: string | null;
  email: string | null;
};

function verifyGuestSessionToken(token: string): GuestSessionIdentity | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, signature] = parts;

  try {
    const header: unknown = JSON.parse(
      Buffer.from(headerPart, "base64url").toString("utf8"),
    );
    const payload: unknown = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8"),
    );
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
      return null;
    }

    const session = payload as Partial<GuestSession>;
    if (
      typeof session.sub !== "string" ||
      (!/^\d{10,11}$/.test(session.sub) &&
        !/^[a-f\d]{24}$/i.test(session.sub)) ||
      (session.phone !== undefined &&
        (typeof session.phone !== "string" ||
          !/^\d{10,11}$/.test(session.phone))) ||
      session.role !== "guest" ||
      session.iss !== SESSION_ISSUER ||
      typeof session.exp !== "number" ||
      session.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    const expected = Buffer.from(signatureFor(`${headerPart}.${payloadPart}`));
    const actual = Buffer.from(signature);
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      return null;
    }
    return {
      accountId: /^[a-f\d]{24}$/i.test(session.sub) ? session.sub : null,
      phone:
        typeof session.phone === "string"
          ? session.phone
          : /^\d{10,11}$/.test(session.sub)
            ? session.sub
            : null,
      email: typeof session.email === "string" ? session.email : null,
    };
  } catch {
    return null;
  }
}

export function getGuestSessionPhone(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyGuestSessionToken(token)?.phone ?? null;
}

export function getGuestSessionAccountId(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyGuestSessionToken(token)?.accountId ?? null;
}

export function accountNeedsMigration(account: {
  email?: string | null;
  emailVerified?: boolean | null;
}) {
  return !account.email || account.emailVerified !== true;
}

export function getGuestSessionIdentity(
  request: NextRequest,
): GuestSessionIdentity | null {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyGuestSessionToken(token);
}

export async function hasValidGuestSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    return verifyGuestSessionToken(token) !== null;
  } catch (error) {
    console.error("Não foi possível verificar a sessão do convidado:", error);
    return false;
  }
}

export function guestAuthorizationError(request: NextRequest) {
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
    console.error("JWT_SECRET ausente ou curto para autenticação de convidado.");
    return NextResponse.json(
      { message: "Autenticação do convidado não configurada" },
      { status: 503 },
    );
  }
  if (getGuestSessionIdentity(request)) return null;
  return NextResponse.json(
    { message: "Entre na sua conta de convidado para continuar" },
    { status: 401 },
  );
}

export function setGuestSessionCookie(
  response: NextResponse,
  token: string,
) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export function clearGuestSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function hashGuestToken(token: string) {
  return createHmac("sha256", getJwtSecret()).update(token).digest("hex");
}
