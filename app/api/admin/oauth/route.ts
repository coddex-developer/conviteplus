import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { decryptAdminSecret, encryptAdminSecret, getAdminSettingsRecord, getLegacyGoogleOAuthCredentials } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import FeatureFlagDB from "@/models/FeatureFlagDB";

const Draft = z.object({ clientId: z.string().trim().min(1).max(300), secret: z.string().trim().min(1).max(500) }).strict();
const Action = z.union([
  z.object({ action: z.enum(["enable", "disable"]) }).strict(),
  z.object({ action: z.enum(["activate", "revoke"]), id: z.string().regex(/^[a-f0-9]{24}$/i) }).strict(),
]);

async function handlePOST(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const data = Draft.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Informe o Client ID e o Client Secret." }, { status: 400 });
    const settings = await getAdminSettingsRecord();
    const origin = new URL(process.env.PUBLIC_APP_URL || settings?.publicAppUrl || request.nextUrl.origin);
    if (origin.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname)) {
      return NextResponse.json({ message: "Configure uma origem pública HTTPS." }, { status: 400 });
    }
    await withDbTransaction(async (session) => {
      const revision = await new OAuthRevisionDB({
        clientId: data.data.clientId, encryptedSecret: encryptAdminSecret(data.data.secret),
        origin: origin.origin, createdBy: admin.id,
      }).save({ session });
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: revision._id, action: "oauth.draft" }, session);
    });
    return NextResponse.json({ saved: true }, { status: 201 });
  } catch {
    return NextResponse.json({ message: "Não foi possível guardar a credencial." }, { status: 500 });
  }
}

async function handlePATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = Action.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Selecione uma ação válida." }, { status: 400 });
    const { action } = parsed.data;
    const id = "id" in parsed.data ? parsed.data.id : undefined;
    const saved = await withDbTransaction(async (session) => {
      const before = await AdminSettingsDB.findOne({ key: "primary" }).select("+googleClientSecretEncrypted").session(session);
      const selectedId = before?.googleOAuthRevisionId;
      const enabling = action === "enable" || action === "activate";
      let revisionId = selectedId ?? null;
      let setAvailability = true;

      if (enabling) {
        const tested = { revokedAt: null, testedAt: { $type: "date" as const } };
        const preferredId = id ?? selectedId;
        const entry = preferredId
          ? await OAuthRevisionDB.findOne({ ...tested, _id: preferredId }).select("+encryptedSecret").session(session)
          : await OAuthRevisionDB.findOne(tested).sort({ testedAt: -1, _id: -1 }).select("+encryptedSecret").session(session);
        if (entry) {
          if (!entry.clientId || !entry.origin || !decryptAdminSecret(entry.encryptedSecret)) return false;
          revisionId = entry._id;
        } else {
          if (preferredId) return false;
          const { clientId, clientSecret } = getLegacyGoogleOAuthCredentials(before);
          if (!clientId || !clientSecret) return false;
        }
      }

      if (action === "revoke") {
        const result = await OAuthRevisionDB.updateOne({ _id: id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
        if (!result.matchedCount) return false;
        setAvailability = Boolean(selectedId && String(selectedId) === id);
        if (setAvailability) revisionId = null;
      }

      if (setAvailability) {
        const retire = new Date(Date.now() + 10 * 60 * 1000);
        if (enabling && selectedId && String(selectedId) !== String(revisionId)) {
          await OAuthRevisionDB.updateOne({ _id: selectedId }, { $set: { retiredUntil: retire } }, { session });
        }
        await AdminSettingsDB.updateOne({ key: "primary" }, { $set: {
          googleOAuthEnabled: enabling,
          googleOAuthRevisionId: revisionId,
          googleLegacyUntil: enabling
            ? (revisionId && !selectedId && before?.googleOAuthEnabled ? retire : before?.googleLegacyUntil ?? null)
            : null,
        } }, { upsert: true, session });
        await FeatureFlagDB.updateOne({ key: "googleGuest" }, { $set: {
          enabled: enabling,
          changedBy: admin.id,
          reason: enabling ? "Acesso com Google ativado no painel OAuth." : "Acesso com Google desativado no painel OAuth.",
        } }, { upsert: true, session, runValidators: true });
      }
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: id ?? revisionId ?? before?._id ?? admin.id, action: `oauth.${action}` }, session);
      return true;
    });
    return saved ? NextResponse.json({ saved: true }) : NextResponse.json({
      message: action === "revoke" ? "A revisão já foi revogada ou não está disponível." : "Configure as credenciais ou teste uma revisão válida para ativar o Google.",
    }, { status: 409 });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar o OAuth." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/oauth", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/oauth", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
