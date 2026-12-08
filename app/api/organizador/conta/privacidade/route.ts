import { exportPersonalData } from "@/lib/privacy/export";
import { deleteOrganizerPersonalData, PrivacyAccountMissingError } from "@/lib/privacy/delete";
import { hasRecentPrivacySession, privacyReauthenticationResponse } from "@/lib/privacy/session";
import { clearSessionCookie } from "@/lib/session";
import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import { isValidBrazilianMobile } from "@/lib/phone";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

async function handlePATCH(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const body = z.object({ sharePhone: z.boolean() }).strict().safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ message: "Informe uma preferência válida." }, { status: 400 });
  try {
    const result = await withDbTransaction(async session => {
      const owner = await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }).session(session);
      if (!owner) return 403;
      if (body.data.sharePhone) {
        const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("phone").session(session);
        if (!user?.phone || !isValidBrazilianMobile(user.phone)) return 400;
        const updated = await OrganizationDB.updateOne({ _id: scope.organizationId, active: true, $or: [{ publicContactUserId: null }, { publicContactUserId: scope.userId }] }, { $set: { publicContactUserId: scope.userId } }, { session });
        if (!updated.matchedCount) return 409;
      } else {
        await OrganizationDB.updateOne({ _id: scope.organizationId, publicContactUserId: scope.userId }, { $set: { publicContactUserId: null } }, { session });
      }
      return 200;
    });
    if (result !== 200) return NextResponse.json({ message: result === 400 ? "Cadastre um celular válido com DDD nos dados da conta." : result === 409 ? "Já existe outro contato autorizado nesta organização." : "Somente o proprietário pode disponibilizar seu telefone." }, { status: result });
    return NextResponse.json({ shared: body.data.sharePhone });
  } catch {
    return NextResponse.json({ message: "Não foi possível salvar a preferência." }, { status: 500 });
  }
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/conta/privacidade", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);

async function handleGET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  if (!await hasRecentPrivacySession(request, "organizer", String(scope.userId))) return privacyReauthenticationResponse();
  return exportPersonalData(request, "organizer", String(scope.userId));
}

async function handleDELETE(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  if (!await hasRecentPrivacySession(request, "organizer", String(scope.userId))) return privacyReauthenticationResponse();
  const confirmation = z.object({ confirmation: z.literal("EXCLUIR") }).strict().safeParse(await request.json().catch(() => null));
  if (!confirmation.success) return NextResponse.json({ message: "Confirme a exclusão definitiva da conta." }, { status: 400 });
  try {
    const result = await deleteOrganizerPersonalData(String(scope.userId), String(scope.organizationId));
    if (!result.deleted) return NextResponse.json({ ...result, code: "PRIVACY_REQUEST_PENDING", message: "Solicitação registrada. Resolva as operações indicadas e confirme a exclusão novamente." }, { status: 202 });
    const response = NextResponse.json(result);
    clearSessionCookie(response, "organizer");
    return response;
  } catch (error) {
    return NextResponse.json({ message: error instanceof PrivacyAccountMissingError ? "Conta não encontrada." : "Não foi possível excluir sua conta." }, { status: error instanceof PrivacyAccountMissingError ? 404 : 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/conta/privacidade", kind: "private",
  authorize: async request => { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none", rate: { limit: 120, seconds: 60 },
}, handleGET);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/conta/privacidade", kind: "private",
  authorize: async request => { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 1024 }, origin: "same-origin", rate: { limit: 5, seconds: 60 },
}, handleDELETE);
