import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { encryptAdminSecret, getAdminSettingsRecord } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import AdminSettingsDB from "@/models/AdminSettingsDB";

const Draft = z.object({ clientId: z.string().trim().min(1).max(300), secret: z.string().trim().min(1).max(500) }).strict();
const Action = z.object({ action: z.enum(["activate", "disable", "revoke"]), id: z.string().regex(/^[a-f0-9]{24}$/i).optional() }).strict();

export async function POST(request: NextRequest) {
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

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = Action.safeParse(await request.json().catch(() => null));
    if (!parsed.success || (parsed.data.action !== "disable" && !parsed.data.id)) return NextResponse.json({ message: "Selecione uma revisão válida." }, { status: 400 });
    const { action, id } = parsed.data;
    const saved = await withDbTransaction(async (session) => {
      const before = await AdminSettingsDB.findOne({ key: "primary" }).session(session);
      const entry = id ? await OAuthRevisionDB.findOne({ _id: id, revokedAt: null }).session(session) : null;
      if (action !== "disable" && !entry) return false;
      if (action === "activate") {
        if (!entry?.testedAt) return false;
        const retire = new Date(Date.now() + 10 * 60 * 1000);
        if (before?.googleOAuthRevisionId && String(before.googleOAuthRevisionId) !== id) {
          await OAuthRevisionDB.updateOne({ _id: before.googleOAuthRevisionId }, { $set: { retiredUntil: retire } }, { session });
        }
        await AdminSettingsDB.updateOne({ key: "primary" }, { $set: {
          googleOAuthEnabled: true, googleOAuthRevisionId: id,
          googleLegacyUntil: before && !before.googleOAuthRevisionId && before.googleOAuthEnabled ? retire : before?.googleLegacyUntil ?? null,
        } }, { upsert: true, session });
      } else {
        if (action === "revoke" && entry) {
          await OAuthRevisionDB.updateOne({ _id: entry._id }, { $set: { revokedAt: new Date() } }, { session });
        }
        if (action === "disable" || String(before?.googleOAuthRevisionId) === id) {
          await AdminSettingsDB.updateOne({ key: "primary" }, { $set: {
            googleOAuthEnabled: false,
            googleOAuthRevisionId: null,
            googleLegacyUntil: null,
          } }, { upsert: true, session });
        }
      }
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: id ?? before?._id ?? admin.id, action: `oauth.${action}` }, session);
      return true;
    });
    return saved ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "Teste uma revisão válida antes de ativá-la." }, { status: 409 });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar o OAuth." }, { status: 500 });
  }
}
