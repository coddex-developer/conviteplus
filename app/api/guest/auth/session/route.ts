import { withApiContract, logApiError } from "@/shared/http/contract";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { endSession,clearSessionCookie,revokeSubjectSessions } from "@/lib/session";
import { getGuestAccount } from "@/lib/guest-account";
import { NextRequest, NextResponse } from "next/server";

async function handleGET(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  try {
    const account = await getGuestAccount(identity.accountId);
    if (!account) {
      return NextResponse.json({ message: "Conta de convidado não encontrada" }, { status: 404 });
    }
    return NextResponse.json({
      name: account.name,
      phone: account.phone ?? null,
      email: account.emailVerified ? account.email ?? null : null,
      googlePicture: account.googlePicture ?? null,
      googleLinked: Boolean(account.googleSub),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    logApiError("/api/guest/auth/session");
    return NextResponse.json(
      { message: "Não foi possível carregar sua conta" },
      { status: 500 },
    );
  }
}

async function handleDELETE(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const response = NextResponse.json({ authenticated: false },{headers:{"Cache-Control":"private, no-store"}});
  if(request.nextUrl.searchParams.get("scope")==="all"){
    const identity=await getGuestSessionIdentity(request);
    if(!identity)return guestAuthorizationError();
    await revokeSubjectSessions("guest",identity.accountId);
    clearSessionCookie(response,"guest");
  }else await endSession(request,response,"guest");
  return response;
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/auth/session",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "none",
  rate: { limit: 120, seconds: 60 }
}, handleGET);

export const DELETE = withApiContract({
  method: "DELETE",
  route: "/api/guest/auth/session",
  kind: "public",
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handleDELETE);
