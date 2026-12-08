import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { connection, NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { readSession } from "@/lib/session";
import UserDB from "@/models/UserDB";

export class AdminAuthConfigurationError extends Error {}

function sameSecret(left: string, right: string) {
  // Hash both inputs to a fixed length before comparing.
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

export async function authenticateAdmin(username: string, password: string) {
  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUsername || !expectedPassword) {
    throw new AdminAuthConfigurationError("Credenciais de administração ausentes");
  }
  const usernameMatches = sameSecret(username, expectedUsername);
  const passwordMatches = sameSecret(password, expectedPassword);
  if (!usernameMatches || !passwordMatches) {
    return null;
  }

  await dbConnect();
  await UserDB.init();
  const user = await UserDB.findOneAndUpdate(
    { role: "admin", login: expectedUsername },
    { $setOnInsert: { name: expectedUsername, active: true } },
    { upsert: true, new: true, runValidators: true },
  ).select("_id active");
  return user?.active === true ? { id: String(user._id) } : null;
}

async function activeAdminSession(cookieStore: { get(name: string): { value: string } | undefined }) {
  const session = await readSession(cookieStore, "admin");
  if (!session || !process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) return null;
  const user = await UserDB.exists({
    _id: session.subjectId,
    role: "admin",
    login: process.env.ADMIN_USERNAME,
    active: true,
  });
  return user ? { id: String(user._id) } : null;
}

export async function getAdminSession(request: NextRequest) {
  return activeAdminSession(request.cookies);
}

export const hasValidAdminSession = cache(async () => {
  await connection();
  return (await activeAdminSession(await cookies())) !== null;
});

export async function adminAuthorizationError(request: NextRequest) {
  try {
    if (await getAdminSession(request)) return null;
    return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  } catch {
    return NextResponse.json({ message: "Autenticação indisponível" }, { status: 503 });
  }
}
