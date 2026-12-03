import type { ClientSession } from "mongoose";
import { getSmtpSettings } from "@/lib/admin-settings";
import { resolveBrandOrigin } from "@/lib/email-brand";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import dbConnect from "@/lib/mongodb";
import { NOTIFICATION_CATALOG } from "@/lib/notifications/catalog";
import { renderNotificationEmail } from "@/lib/notifications/layout";
import { createUnsubscribeToken } from "@/lib/notifications/unsubscribe";
import { describeSmtpError, isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import NotificationSettingDB from "@/models/NotificationSettingDB";
import UserDB from "@/models/UserDB";

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60_000;
const COMMERCIAL_GAP_MS = 24 * 3_600_000;
const WEEKLY_COMMERCIAL_CAP = Math.max(1, Number(process.env.NOTIFICATIONS_WEEKLY_COMMERCIAL_CAP) || 3);

export async function getNotificationSettings() {
  const overrides = await NotificationSettingDB.find().lean();
  const byType = new Map(overrides.map((row) => [row.type, row]));
  return Object.fromEntries(Object.entries(NOTIFICATION_CATALOG).map(([type, def]) => {
    const override = byType.get(type);
    return [type, {
      enabled: def.essential ? true : override?.enabled ?? def.defaultEnabled,
      delayMinutes: override?.delayMinutes ?? def.defaultDelayMinutes,
    }];
  }));
}

export type EnqueueInput = {
  type: string;
  recipientUserId: unknown;
  organizationId?: unknown;
  eventId?: unknown;
  orderId?: unknown;
  providerPaymentId?: string | null;
  payload?: Record<string, unknown>;
  /** Chave por evento de negócio e destinatário; renovações distintas geram chaves distintas. */
  dedupeKey: string;
  delayMinutes?: number;
  mode?: "test" | "production";
};

/** Registra a notificação de forma idempotente; nunca envia SMTP (pode ser chamada dentro de transações). */
export async function enqueueNotification(input: EnqueueInput, session?: ClientSession) {
  const def = NOTIFICATION_CATALOG[input.type];
  if (!def) throw new Error(`Notificação desconhecida: ${input.type}`);
  const settings = (await getNotificationSettings())[input.type];
  if (!settings.enabled) return false;
  const mode = input.mode ?? await mercadoPagoActiveMode();
  const when = new Date(Date.now() + (input.delayMinutes ?? settings.delayMinutes) * 60_000);
  const result = await NotificationOutboxDB.updateOne(
    { dedupeKey: `${mode}:${input.dedupeKey}` },
    {
      $setOnInsert: {
        type: input.type, category: def.category, mode,
        recipientUserId: input.recipientUserId,
        organizationId: input.organizationId ?? null, eventId: input.eventId ?? null, orderId: input.orderId ?? null,
        providerPaymentId: input.providerPaymentId ?? null, payload: input.payload ?? {},
        status: "scheduled", scheduledAt: when, nextAttemptAt: when,
      },
    },
    { upsert: true, session },
  );
  return result.upsertedCount > 0;
}

function backoffMinutes(attempts: number) {
  return Math.min(6 * 60, 5 * 2 ** attempts) * (0.5 + Math.random() / 2);
}

type Claimed = Awaited<ReturnType<typeof claimNext>>;

async function claimNext(now: Date) {
  return NotificationOutboxDB.findOneAndUpdate(
    { $or: [
      { status: "scheduled", nextAttemptAt: { $lte: now } },
      { status: "processing", leaseUntil: { $lt: now } },
    ] },
    { $set: { status: "processing", leaseUntil: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, new: true },
  ).lean();
}

async function settle(id: unknown, update: Record<string, unknown>) {
  await NotificationOutboxDB.updateOne({ _id: id }, { $set: { leaseUntil: null, ...update } });
}

async function deliver(entry: NonNullable<Claimed>, now: Date) {
  const def = NOTIFICATION_CATALOG[entry.type];
  if (!def) return settle(entry._id, { status: "failed", error: "Tipo de notificação desconhecido" });

  // Lease expirou no meio de um envio: o SMTP pode ter aceitado a mensagem; não reenviar às cegas.
  if (entry.sendStartedAt) {
    return settle(entry._id, { status: "uncertain", reason: "Envio sem confirmação; verifique no provedor antes de reenviar." });
  }
  const settings = (await getNotificationSettings())[entry.type];
  if (!settings.enabled) return settle(entry._id, { status: "cancelled", reason: "Automação desativada" });

  const decision = def.revalidate ? await def.revalidate(entry) : { action: "send" as const };
  if (decision.action === "cancel") return settle(entry._id, { status: "cancelled", reason: decision.reason });
  if (decision.action === "defer") {
    return settle(entry._id, { status: "scheduled", nextAttemptAt: new Date(now.getTime() + decision.minutes * 60_000), reason: decision.reason });
  }

  const user = await UserDB.findOne({ _id: entry.recipientUserId, active: true }).select("login marketingOptOutAt").lean();
  if (!user?.login) return settle(entry._id, { status: "cancelled", reason: "Destinatário indisponível" });

  if (entry.category === "commercial") {
    if (user.marketingOptOutAt) return settle(entry._id, { status: "suppressed", reason: "Destinatário descadastrado" });
    const recent = await NotificationOutboxDB.find({
      recipientUserId: entry.recipientUserId, category: "commercial", status: "accepted", sentAt: { $gte: new Date(now.getTime() - 7 * 86_400_000) },
    }).select("sentAt").lean();
    if (recent.length >= WEEKLY_COMMERCIAL_CAP) return settle(entry._id, { status: "suppressed", reason: "Limite semanal de mensagens comerciais" });
    if (recent.some((row) => row.sentAt && now.getTime() - row.sentAt.getTime() < COMMERCIAL_GAP_MS)) {
      return entry.attempts >= 4
        ? settle(entry._id, { status: "suppressed", reason: "Limite diário de mensagens comerciais" })
        : settle(entry._id, { status: "scheduled", nextAttemptAt: new Date(now.getTime() + COMMERCIAL_GAP_MS), reason: "Aguardando intervalo entre mensagens comerciais" });
    }
  }

  const [smtp, origin] = await Promise.all([getSmtpSettings(), resolveBrandOrigin()]);
  if (!isSmtpConfigured(smtp) || (!def.essential && !smtp.enabled) || !origin) {
    return settle(entry._id, {
      status: "scheduled", nextAttemptAt: new Date(now.getTime() + 60 * 60_000),
      reason: !origin ? "URL pública do aplicativo não configurada" : "SMTP não configurado ou desativado",
    });
  }

  const content = renderNotificationEmail(
    def.render((entry.payload ?? {}) as Record<string, unknown>),
    origin,
    entry.category === "commercial" ? `${origin}/api/notificacoes/descadastrar?token=${createUnsubscribeToken(String(entry.recipientUserId))}` : undefined,
  );
  await NotificationOutboxDB.updateOne({ _id: entry._id }, { $set: { sendStartedAt: now } });
  try {
    const info = await sendNotificationEmail(smtp, { to: user.login, ...content });
    await settle(entry._id, { status: "accepted", sentAt: new Date(), sendStartedAt: null, messageId: String(info?.messageId ?? "").slice(0, 200), error: "", reason: "" });
  } catch (error) {
    const smtpError = (typeof error === "object" && error ? error : {}) as { responseCode?: number; command?: string };
    const definite = (typeof smtpError.responseCode === "number" && smtpError.responseCode >= 400)
      || (smtpError.command !== undefined && ["CONN", "EHLO", "AUTH", "MAIL FROM", "RCPT TO"].includes(smtpError.command));
    const message = describeSmtpError(error).slice(0, 300);
    if (!definite) return settle(entry._id, { status: "uncertain", error: message, reason: "Resposta do SMTP não confirmou a entrega ao provedor." });
    const permanent = typeof smtpError.responseCode === "number" && smtpError.responseCode >= 500 && smtpError.responseCode !== 535;
    if (permanent || entry.attempts >= MAX_ATTEMPTS) return settle(entry._id, { status: "failed", sendStartedAt: null, error: message });
    return settle(entry._id, { status: "scheduled", sendStartedAt: null, error: message, nextAttemptAt: new Date(now.getTime() + backoffMinutes(entry.attempts) * 60_000) });
  }
}

/** Processa um lote com claim atômico e lease recuperável; nenhuma falha de e-mail afeta a operação de origem. */
export async function processOutbox(options: { limit?: number; now?: Date } = {}) {
  await dbConnect();
  const now = options.now ?? new Date();
  const limit = options.limit ?? 25;
  let processed = 0;
  for (; processed < limit; processed++) {
    const entry = await claimNext(now);
    if (!entry) break;
    try {
      await deliver(entry, now);
    } catch (error) {
      console.error("Falha ao processar notificação:", entry.type);
      await settle(entry._id, {
        status: entry.attempts >= MAX_ATTEMPTS ? "failed" : "scheduled",
        nextAttemptAt: new Date(now.getTime() + backoffMinutes(entry.attempts) * 60_000),
        error: error instanceof Error ? error.message.slice(0, 300) : "Erro interno",
      });
    }
  }
  return { processed };
}
