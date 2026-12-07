import {sameOrigin} from "@/lib/ticketing/same-origin";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { endSession,clearSessionCookie,revokeSubjectSessions } from "@/lib/session";
import { getGuestAccount } from "@/lib/guest-account";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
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
  } catch (error) {
    console.error("Erro ao buscar conta do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar sua conta" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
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
