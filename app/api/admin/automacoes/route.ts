import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { resolveBrandOrigin } from "@/lib/email-brand";
import dbConnect from "@/lib/mongodb";
import { NOTIFICATION_CATALOG } from "@/lib/notifications/catalog";
import { renderNotificationEmail } from "@/lib/notifications/layout";
import { SAMPLE_PAYLOAD } from "@/lib/notifications/samples";
import { processOutbox } from "@/lib/notifications/outbox";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import NotificationSettingDB from "@/models/NotificationSettingDB";

const types = Object.keys(NOTIFICATION_CATALOG) as [string, ...string[]];
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), type: z.enum(types), enabled: z.boolean().optional(), delayMinutes: z.number().int().min(0).max(60 * 24 * 90).optional() }).strict(),
  z.object({ action: z.literal("retry"), id: z.string().regex(/^[a-f0-9]{24}$/i) }).strict(),
  z.object({ action: z.literal("test"), type: z.enum(types) }).strict(),
]);

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira os dados informados." }, { status: 400 });
    await dbConnect();
    const body = parsed.data;

    if (body.action === "settings") {
      const def = NOTIFICATION_CATALOG[body.type];
      if (def.essential && (body.enabled === false || (body.delayMinutes !== undefined && body.delayMinutes !== 0))) {
        return NextResponse.json({ message: "Mensagens essenciais não podem ser desativadas ou adiadas." }, { status: 400 });
      }
      await withDbTransaction(async (session) => {
        const row = await NotificationSettingDB.findOneAndUpdate({ type: body.type }, {
          $set: { ...(body.enabled !== undefined && { enabled: body.enabled }), ...(body.delayMinutes !== undefined && { delayMinutes: body.delayMinutes }) },
        }, { upsert: true, new: true, runValidators: true, session });
        await recordAudit({ actorId: actor.id, role: "admin", resourceId: row._id, action: "automation.settings", reason: body.type }, session);
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "retry") {
      // Só falhas definitivas voltam à fila; estados incertos exigem verificação no provedor antes de qualquer reenvio.
      const entry = await withDbTransaction(async (session) => {
        const changed = await NotificationOutboxDB.findOneAndUpdate(
          { _id: body.id, status: "failed", mode: "production", sendStartedAt: null },
          { $set: { status: "scheduled", nextAttemptAt: new Date(), attempts: 0, error: "", reason: "Reprocessado pelo administrador" } },
          { session },
        );
        if (!changed) return null;
        await recordAudit({ actorId: actor.id, role: "admin", resourceId: changed._id, action: "automation.retry", reason: changed.type }, session);
        return changed;
      });
      if (!entry) return NextResponse.json({ message: "Somente falhas definitivas podem ser reprocessadas." }, { status: 409 });
      await processOutbox({ limit: 1 });
      const current = await NotificationOutboxDB.findById(entry._id).select("status reason").lean();
      return NextResponse.json({ status: current?.status, reason: current?.reason });
    }

    // Teste: sempre para o contato configurado do administrador, nunca para um endereço informado no navegador.
    const [smtp, settings, origin] = await Promise.all([getSmtpSettings(), getAdminSettingsRecord(), resolveBrandOrigin()]);
    const to = settings?.contactEmail || smtp.fromEmail;
    if (!isSmtpConfigured(smtp) || !to || !origin) {
      return NextResponse.json({ message: "Configure o SMTP, o e-mail de contato e a URL pública antes de enviar um teste." }, { status: 409 });
    }
    const content = renderNotificationEmail(NOTIFICATION_CATALOG[body.type].render(SAMPLE_PAYLOAD), origin);
    await sendNotificationEmail(smtp, { to, ...content, subject: `[Teste] ${content.subject}` });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: "Não foi possível concluir a ação." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/automacoes", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
