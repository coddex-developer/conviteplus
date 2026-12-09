import { randomUUID } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { getSmtpSettings } from "@/lib/admin-settings";
import { resolveBrandOrigin } from "@/lib/email-brand";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { NOTIFICATION_CATALOG } from "@/lib/notifications/catalog";
import { renderNotificationEmail } from "@/lib/notifications/layout";
import { createUnsubscribeToken } from "@/lib/notifications/unsubscribe";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import NotificationSettingDB from "@/models/NotificationSettingDB";
import UserDB from "@/models/UserDB";

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60_000;
const COMMERCIAL_GAP_MS = 24 * 3_600_000;
const WEEKLY_COMMERCIAL_CAP = Math.max(1, Number(process.env.NOTIFICATIONS_WEEKLY_COMMERCIAL_CAP) || 3);

export async function getNotificationSettings() {
  await dbConnect();
  const overrides = await NotificationSettingDB.find().lean();
  const byType = new Map(overrides.map((row) => [row.type, row]));
  return Object.fromEntries(Object.entries(NOTIFICATION_CATALOG).map(([type, def]) => {
    const override = byType.get(type);
    return [type, {
      enabled: def.essential ? true : override?.enabled ?? def.defaultEnabled,
      delayMinutes: def.essential ? 0 : override?.delayMinutes ?? def.defaultDelayMinutes,
    }];
  }));
}

export type EnqueueInput = {
  type: string;
  recipientUserId: Types.ObjectId | string;
  organizationId?: Types.ObjectId | string | null;
  eventId?: Types.ObjectId | string | null;
  orderId?: Types.ObjectId | string | null;
  providerPaymentId?: string | null;
  payload?: Record<string, unknown>;
  /** Chave por evento de negócio e destinatário; renovações distintas geram chaves distintas. */
  dedupeKey: string;
  delayMinutes?: number;
  mode?: "test" | "production";
};

/** Registra a notificação de forma idempotente; nunca envia SMTP (pode ser chamada dentro de transações). */
export async function enqueueNotification(input: EnqueueInput, session?: ClientSession) {
  await dbConnect();
  const def = NOTIFICATION_CATALOG[input.type];
  if (!def) throw new Error(`Notificação desconhecida: ${input.type}`);
  const settings = (await getNotificationSettings())[input.type];
  if (!settings.enabled) return false;
  const mode = input.mode ?? "production";
  if (mode !== "production") return false; // Test purchases never email real customers.
  const when = new Date(Date.now() + (input.delayMinutes ?? settings.delayMinutes) * 60_000);
  await NotificationOutboxDB.init();
  const persist = async (tx: ClientSession) => {
    const recipient = await UserDB.updateOne({ _id: input.recipientUserId, role: "organizer", active: true }, { $inc: { privacyGuard: 1 } }, { session: tx });
    if (!recipient.matchedCount) return false;
    const result = await NotificationOutboxDB.updateOne(
    { dedupeKey: `${mode}:${String(input.recipientUserId)}:${input.dedupeKey}` },
    {
      $setOnInsert: {
        type: input.type, category: def.category, mode,
        recipientUserId: input.recipientUserId,
        organizationId: input.organizationId ?? null, eventId: input.eventId ?? null, orderId: input.orderId ?? null,
        providerPaymentId: input.providerPaymentId ?? null, payload: input.payload ?? {},
        status: "scheduled", scheduledAt: when, nextAttemptAt: when,
      },
    },
    { upsert: true, session: tx },
    );
    return result.upsertedCount > 0;
  };
  return session ? persist(session) : withDbTransaction(persist);
}

function backoffMinutes(attempts: number) {
  return Math.min(6 * 60, 5 * 2 ** attempts) * (0.5 + Math.random() / 2);
}

type Claimed = Awaited<ReturnType<typeof claimNext>>;

async function claimNext(now: Date) {
  return NotificationOutboxDB.findOneAndUpdate(
    { mode: "production", $or: [
      { status: "scheduled", nextAttemptAt: { $lte: now } },
      { status: "processing", leaseUntil: { $lt: now } },
    ] },
    { $set: { status: "processing", claimToken: randomUUID(), leaseUntil: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, new: true },
  ).lean();
}

async function settle(entry: NonNullable<Claimed>, update: Record<string, unknown>) {
  await NotificationOutboxDB.updateOne({ _id: entry._id, status: "processing", claimToken: entry.claimToken }, { $set: { leaseUntil: null, claimToken: null, ...update } });
}

async function deliver(entry: NonNullable<Claimed>, now: Date) {
  const def = NOTIFICATION_CATALOG[entry.type];
  if (!def) return settle(entry, { status: "failed", error: "Tipo de notificação desconhecido" });

  // Lease expirou no meio de um envio: o SMTP pode ter aceitado a mensagem; não reenviar às cegas.
  if (entry.sendStartedAt) {
    return settle(entry, { status: "uncertain", reason: "Envio sem confirmação; verifique no provedor antes de reenviar." });
  }
  const settings = (await getNotificationSettings())[entry.type];
  if (!settings.enabled) return settle(entry, { status: "cancelled", reason: "Automação desativada" });

  const decision = def.revalidate ? await def.revalidate(entry) : { action: "send" as const };
  if (decision.action === "cancel") return settle(entry, { status: "cancelled", reason: decision.reason });
  if (decision.action === "defer") {
    return settle(entry, { status: "scheduled", nextAttemptAt: new Date(now.getTime() + decision.minutes * 60_000), reason: decision.reason });
  }

  const user = await UserDB.findOne({ _id: entry.recipientUserId, role:"organizer", active: true, emailVerifiedAt: {$ne:null} }).select("login marketingOptOutAt").lean();
  if (entry.organizationId && (!(await OrganizationDB.exists({_id:entry.organizationId,active:true})) || !(await OrganizationMemberDB.exists({organizationId:entry.organizationId,userId:entry.recipientUserId,active:true})))) return settle(entry,{status:"cancelled",reason:"Organização ou vínculo indisponível"});
  if (!user?.login) return settle(entry, { status: "cancelled", reason: "Destinatário indisponível" });

  if (entry.category === "commercial") {
    if (user.marketingOptOutAt) return settle(entry, { status: "suppressed", reason: "Destinatário descadastrado" });
    const recent = await NotificationOutboxDB.find({
      recipientUserId: entry.recipientUserId, category: "commercial", status: "accepted", sentAt: { $gte: new Date(now.getTime() - 7 * 86_400_000) },
    }).select("sentAt").lean();
    if (recent.length >= WEEKLY_COMMERCIAL_CAP) return settle(entry, { status: "suppressed", reason: "Limite semanal de mensagens comerciais" });
    if (recent.some((row) => row.sentAt && now.getTime() - row.sentAt.getTime() < COMMERCIAL_GAP_MS)) {
      return entry.attempts >= 4
        ? settle(entry, { status: "suppressed", reason: "Limite diário de mensagens comerciais" })
        : settle(entry, { status: "scheduled", nextAttemptAt: new Date(now.getTime() + COMMERCIAL_GAP_MS), reason: "Aguardando intervalo entre mensagens comerciais" });
    }
  }

  const [smtp, origin] = await Promise.all([getSmtpSettings(), resolveBrandOrigin()]);
  if (!isSmtpConfigured(smtp) || !smtp.enabled || !origin) {
    return settle(entry, {
      status: "scheduled", nextAttemptAt: new Date(now.getTime() + 60 * 60_000),
      reason: !origin ? "URL pública do aplicativo não configurada" : "SMTP não configurado ou desativado",
    });
  }

  const content = renderNotificationEmail(
    def.render((entry.payload ?? {}) as Record<string, unknown>),
    origin,
    entry.category === "commercial" ? `${origin}/api/notificacoes/descadastrar?token=${createUnsubscribeToken(String(entry.recipientUserId))}` : undefined,
  );
  // Claim a per-recipient commercial slot atomically, preventing parallel cron/after calls from spamming.
  if (entry.category === "commercial") {
    const slot = await UserDB.updateOne({ _id:entry.recipientUserId,active:true,marketingOptOutAt:null,$or:[{marketingLastAttemptAt:null},{marketingLastAttemptAt:{$lte:new Date(Date.now()-COMMERCIAL_GAP_MS)}}]},{$set:{marketingLastAttemptAt:new Date()}},{timestamps:false});
    if (!slot.matchedCount) return settle(entry,{status:"scheduled",nextAttemptAt:new Date(Date.now()+COMMERCIAL_GAP_MS),reason:"Aguardando intervalo de mensagens opcionais"});
  }
  const started = await NotificationOutboxDB.updateOne({ _id: entry._id, status:"processing", claimToken:entry.claimToken, leaseUntil:{$gt:now} }, { $set: { sendStartedAt: new Date() } });
  if (!started.matchedCount) return;
  const recipientStillActive = await UserDB.exists({ _id: entry.recipientUserId, role: "organizer", active: true, login: user.login, emailVerifiedAt: { $ne: null }, ...(entry.category === "commercial" ? { marketingOptOutAt: null } : {}) });
  if (!recipientStillActive) return settle(entry, { status: "suppressed", payload: {}, sendStartedAt: null, reason: "Destinatário indisponível", error: "" });
  try {
    const info = await sendNotificationEmail(smtp, { to: user.login, ...content });
    // A persistence failure after SMTP acceptance is uncertain, never a retryable SMTP error.
    try { await settle(entry, { status: "accepted", sentAt: new Date(), sendStartedAt: null, messageId: String(info?.messageId ?? "").slice(0, 200), error: "", reason: "" }); } catch { console.error("SMTP aceitou, mas o resultado não foi persistido:",entry.type); }
  } catch (error) {
    const smtpError = (typeof error === "object" && error ? error : {}) as { responseCode?: number; command?: string };
    const definite = (typeof smtpError.responseCode === "number" && smtpError.responseCode >= 400)
      || (smtpError.command !== undefined && ["CONN", "EHLO", "AUTH", "MAIL FROM", "RCPT TO"].includes(smtpError.command));
    const message = "SMTP_DELIVERY_FAILED";
    if (!definite) return settle(entry, { status: "uncertain", error: message, reason: "Resposta do SMTP não confirmou a entrega ao provedor." });
    const permanent = typeof smtpError.responseCode === "number" && smtpError.responseCode >= 500 && smtpError.responseCode !== 535;
    if (permanent || entry.attempts >= MAX_ATTEMPTS) return settle(entry, { status: "failed", sendStartedAt: null, error: message });
    return settle(entry, { status: "scheduled", sendStartedAt: null, error: message, nextAttemptAt: new Date(now.getTime() + backoffMinutes(entry.attempts) * 60_000) });
  }
}

/** Processa um lote com claim atômico e lease recuperável; nenhuma falha de e-mail afeta a operação de origem. */
export async function processOutbox(options: { limit?: number; now?: Date } = {}) {
  await dbConnect();
  const limit = Math.max(1,Math.min(50,options.limit ?? 15));
  let processed = 0;
  for (; processed < limit; processed++) {
    const now = options.now ?? new Date();
    const entry = await claimNext(now);
    if (!entry) break;
    try {
      await deliver(entry, now);
    } catch {
      console.error("Falha ao processar notificação:", entry.type);
      const current = await NotificationOutboxDB.findOne({_id:entry._id,claimToken:entry.claimToken,status:"processing"}).select("sendStartedAt").lean();
      if(!current)continue;
      await settle(entry, {
        status: current.sendStartedAt ? "uncertain" : entry.attempts >= MAX_ATTEMPTS ? "failed" : "scheduled",
        nextAttemptAt: new Date(now.getTime() + backoffMinutes(entry.attempts) * 60_000),
        error: "NOTIFICATION_PROCESSING_FAILED",
      });
    }
  }
  return { processed };
}
