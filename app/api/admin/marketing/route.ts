import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { isMarketingProvider, providerFields, validProviderId, readProviderSettings, testWindowMs } from "@/lib/marketing-settings";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import MarketingSettingsDB from "@/models/MarketingSettingsDB";
import dbConnect from "@/lib/mongodb";

const headers = { "Cache-Control": "private, no-store" };
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), provider: z.enum(["google-ads", "meta-pixel"]), id: z.string().trim().max(25), trackInviteClick: z.boolean(), expectedId: z.string().max(25) }).strict(),
  z.object({ action: z.literal("prepare"), provider: z.enum(["google-ads", "meta-pixel"]), id: z.string().max(25) }).strict(),
  z.object({ action: z.literal("verify"), provider: z.enum(["google-ads", "meta-pixel"]), id: z.string().max(25), confirmed: z.literal(true) }).strict(),
  z.object({ action: z.literal("toggle"), provider: z.enum(["google-ads", "meta-pixel"]), id: z.string().max(25), enabled: z.boolean() }).strict(),
]);
async function handleGET(request: NextRequest) {
  try {
    if (!(await getAdminSession(request))) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    const provider = request.nextUrl.searchParams.get("provider") ?? "";
    if (!isMarketingProvider(provider)) return NextResponse.json({ message: "Integração inválida." }, { status: 400, headers });
    return NextResponse.json(await readProviderSettings(provider), { headers });
  } catch { return NextResponse.json({ message: "Configuração indisponível." }, { status: 503, headers }); }
}

async function handlePATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.startsWith("application/json"))
      return NextResponse.json({ message: "Solicitação inválida." }, { status: 403, headers });
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success || !validProviderId(parsed.data.provider, parsed.data.id))
      return NextResponse.json({ message: "Confira o identificador e a ação." }, { status: 400, headers });
    const data = parsed.data;
    const fields = providerFields(data.provider);
    await dbConnect();
    await MarketingSettingsDB.init();
    // Create the singleton without changing the other provider.
    try { await MarketingSettingsDB.updateOne({ key: "primary" }, { $setOnInsert: { key: "primary" } }, { upsert: true }); }
    catch (error) { if ((error as { code?: number }).code !== 11000) throw error; }
    const changed = await withDbTransaction(async session => {
      const filter: Record<string, unknown> = { key: "primary", [fields.id]: data.action === "save" ? data.expectedId : data.id };
      if (data.action === "save" && !data.expectedId) filter[fields.id] = { $in: ["", null] };
      const changes: Record<string, unknown> = {};
      if (data.action === "save") {
        changes[fields.id] = data.id;
        changes[fields.track] = data.trackInviteClick;
        if (data.id !== data.expectedId) {
          changes[fields.verified] = null;
          changes[fields.test] = null;
          changes[fields.enabled] = false;
        }
      } else if (data.action === "prepare") {
        changes[fields.test] = new Date();
      } else if (data.action === "verify") {
        filter[fields.test] = { $gte: new Date(Date.now() - testWindowMs), $lte: new Date() };
        changes[fields.verified] = new Date();
        changes[fields.test] = null;
      } else {
        if (data.enabled) filter[fields.verified] = { $type: "date" };
        changes[fields.enabled] = data.enabled;
      }
      const row = await MarketingSettingsDB.findOneAndUpdate(filter, { $set: changes }, { new: true, runValidators: true, session });
      if (!row) return false;
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: row._id,
        action: "marketing." + data.provider + "." + data.action, ...(data.action === "verify" ? { reason: "Recebimento confirmado manualmente pelo administrador no diagnóstico externo" } : {}) }, session);
      return true;
    });
    if (!changed) return NextResponse.json({ message: "Configuração alterada ou teste pendente/expirado. Atualize a página e tente novamente." }, { status: 409, headers });
    return NextResponse.json({ saved: true, settings: await readProviderSettings(data.provider) }, { headers });
  } catch { return NextResponse.json({ message: "Não foi possível salvar as configurações." }, { status: 503, headers }); }
}

export const GET = withApiContract({
  method: "GET", route: "/api/admin/marketing", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/marketing", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
