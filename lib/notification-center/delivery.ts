import { createHash, randomUUID } from "node:crypto";
import { sendNotification } from "web-push";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getSmtpSettings } from "@/lib/admin-settings";
import { resolveBrandOrigin } from "@/lib/email-brand";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import NotificationPreferenceDB from "@/models/NotificationPreferenceDB";
import NotificationPushSubscriptionDB from "@/models/NotificationPushSubscriptionDB";
import NotificationDeliveryReceiptDB from "@/models/NotificationDeliveryReceiptDB";
import EventDB from "@/models/EventDB";
import type { NotificationPrincipal } from "./auth";
import type { NotificationItem, NotificationRole } from "./types";
import type { NotificationPreferences } from "./preferences-types";
import { listNotificationFeed } from "./feed";
import { isWithinQuietHours, preferencesForClient } from "./preferences";
import { decryptPushSubscription, getVapidConfiguration } from "./push";
import { resolveDeliveryRecipient } from "./delivery-principal";

const LEASE_MS = 2 * 60_000;
const LOOKBACK_MS = 10 * 60_000;
const EMAIL_GAP_MS = 15 * 60_000;
const PUSH_GAP_MS = 60_000;
const POLL_MS = 5 * 60_000;

export type NotificationDeliveryScope = { recipientKey?: string; eventId?: string; guestAccountId?: string; organizationId?: string; includeAdmin?: boolean };
type DeliveryResult = { processed: number; pushSent: number; emailSent: number; failed: number };
type StoredIdentity = { role: NotificationRole; recipientKey: string; subjectId: unknown; organizationId?: unknown };
type PushJob = StoredIdentity & { _id: unknown; subscriptionEncrypted: string; cursorAt: Date; enabledAt: Date; expiresAt?: Date | null; lastSentAt?: Date | null; failureCount?: number };
type EmailJob = StoredIdentity & { _id: unknown; emailCursorAt?: Date | null; emailEnabledAt?: Date | null; emailLastSentAt?: Date | null };

export function notificationCenterPath(role: NotificationRole) {
  return role === "admin" ? "/admin/notificacoes" : role === "organizer" ? "/organizador/notificacoes" : "/convidado/notificacoes";
}

/** No guest names, event titles, payment details or message excerpts reach a lock screen. */
export function genericPushPayload(role: NotificationRole) {
  return JSON.stringify({ title: "ConvitePlus", body: "Você tem novas atualizações na sua central de notificações.", url: notificationCenterPath(role), tag: `conviteplus-${role}` });
}

export function eligibleDeliveryItems(items: NotificationItem[], preferences: NotificationPreferences) {
  return items.filter((item) => item.canMarkUnread && !item.readAt && !item.archivedAt && preferences.categories[item.category]);
}

async function deliveryScopeFilter(scope?: NotificationDeliveryScope): Promise<Record<string, unknown>> {
  if (!scope) return {};
  if (scope.recipientKey) return { recipientKey: scope.recipientKey };
  const clauses: Record<string, unknown>[] = [];
  if (scope.guestAccountId && Types.ObjectId.isValid(scope.guestAccountId)) clauses.push({ role: "guest", subjectId: new Types.ObjectId(scope.guestAccountId) });
  if (scope.organizationId && Types.ObjectId.isValid(scope.organizationId)) clauses.push({ role: "organizer", organizationId: new Types.ObjectId(scope.organizationId) });
  if (scope.includeAdmin) clauses.push({ role: "admin" });
  if (scope.eventId && Types.ObjectId.isValid(scope.eventId)) {
    const event = await EventDB.findById(scope.eventId).select("organizationId").lean();
    if (event) clauses.push(event.organizationId ? { role: "organizer", organizationId: event.organizationId } : { role: "admin" });
  }
  // An invalid/deleted target must never expand a targeted wake-up to every account.
  return clauses.length ? { $or: clauses } : { recipientKey: "unavailable" };
}

async function unreadCandidates(principal: NotificationPrincipal, preferences: NotificationPreferences, cursor: Date, enabledAt: Date, now: Date) {
  const since = new Date(Math.max(enabledAt.getTime(), cursor.getTime() - LOOKBACK_MS));
  const items: NotificationItem[] = [];
  // One generic summary covers the central at this time; query each enabled category
  // so a busy category cannot hide an eligible update from another category.
  for (const category of ["requests", "activity", "billing", "support"] as const) {
    if (!preferences.categories[category]) continue;
    const feed = await listNotificationFeed(principal, { category, filter: "unread", q: "", page: 1, pageSize: 50, since });
    items.push(...eligibleDeliveryItems(feed.items, preferences).filter((item) => new Date(item.createdAt) <= now));
  }
  return items;
}

async function unattemptedItems(targetKey: string, items: NotificationItem[]) {
  if (!items.length) return [];
  const existing = await NotificationDeliveryReceiptDB.find({ targetKey, notificationId: { $in: items.map((item) => item.id) } }).select("notificationId").lean();
  const ids = new Set(existing.map((item) => String(item.notificationId)));
  return items.filter((item) => !ids.has(item.id));
}

async function reserveReceipts(targetKey: string, recipientKey: string, channel: "push" | "email", claimToken: string, items: NotificationItem[], now: Date) {
  await NotificationDeliveryReceiptDB.bulkWrite(items.map((item) => ({ updateOne: {
    filter: { targetKey, notificationId: item.id },
    update: { $setOnInsert: { targetKey, notificationId: item.id, recipientKey, channel, claimToken, outcome: "attempted", attemptedAt: now, expiresAt: new Date(now.getTime() + 90 * 86_400_000) } },
    upsert: true,
  } })));
  return NotificationDeliveryReceiptDB.countDocuments({ targetKey, claimToken });
}

async function processPush(job: PushJob, claimToken: string, config: NonNullable<Awaited<ReturnType<typeof getVapidConfiguration>>>, now: Date): Promise<"sent" | "skipped" | "failed"> {
  const claim = { _id: job._id, claimToken };
  const settle = (fields: Record<string, unknown>) => NotificationPushSubscriptionDB.updateOne(claim, { $set: { ...fields, leaseUntil: null, claimToken: null, sendStartedAt: null } });
  const recipient = await resolveDeliveryRecipient(job);
  if (!recipient || (job.expiresAt && new Date(job.expiresAt) <= now)) {
    await NotificationPushSubscriptionDB.deleteOne(claim);
    return "skipped";
  }
  const record = await NotificationPreferenceDB.findOne({ recipientKey: job.recipientKey }).lean();
  const preferences = preferencesForClient(record);
  if (!preferences.channels.push) {
    await settle({ cursorAt: now, nextAttemptAt: new Date(now.getTime() + 86_400_000) }); return "skipped";
  }
  if (isWithinQuietHours(preferences, now)) {
    await settle({ nextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped";
  }
  if (job.lastSentAt && now.getTime() - new Date(job.lastSentAt).getTime() < PUSH_GAP_MS) {
    await settle({ nextAttemptAt: new Date(new Date(job.lastSentAt).getTime() + PUSH_GAP_MS) }); return "skipped";
  }
  const subscription = decryptPushSubscription(job.subscriptionEncrypted);
  if (!subscription) { await settle({ disabledAt: now, errorCode: "invalid_subscription" }); return "failed"; }
  const enabledAt = new Date(Math.max(new Date(job.enabledAt).getTime(), record?.pushEnabledAt ? new Date(record.pushEnabledAt).getTime() : 0));
  const targetKey = `push:${job._id}`;
  const items = await unattemptedItems(targetKey, await unreadCandidates(recipient.principal, preferences, new Date(job.cursorAt), enabledAt, now));
  if (!items.length) { await settle({ cursorAt: now, nextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  const current = await NotificationPreferenceDB.findOne({ recipientKey: job.recipientKey }).lean();
  const latest = preferencesForClient(current);
  const eligible = eligibleDeliveryItems(items, latest);
  if (!latest.channels.push || isWithinQuietHours(latest) || !eligible.length) { await settle({ nextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  const gate = await NotificationPushSubscriptionDB.updateOne({ ...claim, leaseUntil: { $gt: new Date() }, recipientKey: job.recipientKey }, { $set: { sendStartedAt: now } });
  if (!gate.matchedCount) return "skipped";
  if (!await reserveReceipts(targetKey, job.recipientKey, "push", claimToken, eligible, now)) { await settle({ cursorAt: now, nextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  try {
    await sendNotification(subscription, genericPushPayload(job.role), { vapidDetails: config, timeout: 8000, TTL: 3600, urgency: "normal", topic: createHash("sha256").update(job.recipientKey).digest("base64url").slice(0, 32) });
    await NotificationDeliveryReceiptDB.updateMany({ targetKey, claimToken }, { $set: { outcome: "sent" } });
    await settle({ cursorAt: now, lastSentAt: now, nextAttemptAt: new Date(now.getTime() + PUSH_GAP_MS), failureCount: 0, errorCode: null });
    return "sent";
  } catch (error) {
    const status = error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
    if (status === 404 || status === 410) {
      await NotificationDeliveryReceiptDB.updateMany({ targetKey, claimToken }, { $set: { outcome: "rejected" } });
      await NotificationPushSubscriptionDB.deleteOne(claim);
    } else if (status === 429 || status === 503) {
      // The push service explicitly refused this attempt; retry the same occurrence later.
      await NotificationDeliveryReceiptDB.deleteMany({ targetKey, claimToken });
      const attempts = (job.failureCount ?? 0) + 1;
      await settle({ nextAttemptAt: new Date(now.getTime() + Math.min(60, 2 ** Math.min(attempts, 6)) * 60_000), failureCount: attempts, errorCode: "temporarily_unavailable" });
    } else {
      // An ambiguous connection failure may already have reached the service. Never replay it.
      await NotificationDeliveryReceiptDB.updateMany({ targetKey, claimToken }, { $set: { outcome: status ? "rejected" : "uncertain" } });
      await settle({ cursorAt: now, nextAttemptAt: new Date(now.getTime() + POLL_MS), failureCount: (job.failureCount ?? 0) + 1, errorCode: status ? "push_rejected" : "delivery_uncertain", ...([400, 401, 403, 413].includes(status) ? { disabledAt: now } : {}) });
    }
    return "failed";
  }
}

async function processEmail(job: EmailJob, claimToken: string, smtp: Awaited<ReturnType<typeof getSmtpSettings>>, origin: string, now: Date): Promise<"sent" | "skipped" | "failed"> {
  const claim = { _id: job._id, emailClaimToken: claimToken };
  const settle = (fields: Record<string, unknown>) => NotificationPreferenceDB.updateOne(claim, { $set: { ...fields, emailLeaseUntil: null, emailClaimToken: null, emailSendStartedAt: null } });
  const recipient = await resolveDeliveryRecipient(job);
  if (!recipient?.email) { await settle({ "channels.email": false }); return "skipped"; }
  const preferences = preferencesForClient(job);
  if (isWithinQuietHours(preferences, now)) { await settle({ emailNextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  if (job.emailLastSentAt && now.getTime() - new Date(job.emailLastSentAt).getTime() < EMAIL_GAP_MS) {
    await settle({ emailNextAttemptAt: new Date(new Date(job.emailLastSentAt).getTime() + EMAIL_GAP_MS) }); return "skipped";
  }
  const targetKey = `email:${job._id}`;
  const enabledAt = job.emailEnabledAt ? new Date(job.emailEnabledAt) : now;
  const items = await unattemptedItems(targetKey, await unreadCandidates(recipient.principal, preferences, job.emailCursorAt ? new Date(job.emailCursorAt) : enabledAt, enabledAt, now));
  if (!items.length) { await settle({ emailCursorAt: now, emailNextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  const latest = preferencesForClient(await NotificationPreferenceDB.findOne({ recipientKey: job.recipientKey }).lean());
  const eligible = eligibleDeliveryItems(items, latest);
  if (!latest.channels.email || isWithinQuietHours(latest) || !eligible.length) { await settle({ emailNextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  const gate = await NotificationPreferenceDB.updateOne({ ...claim, "channels.email": true, emailLeaseUntil: { $gt: new Date() } }, { $set: { emailSendStartedAt: now } });
  if (!gate.matchedCount) return "skipped";
  if (!await reserveReceipts(targetKey, job.recipientKey, "email", claimToken, eligible, now)) { await settle({ emailCursorAt: now, emailNextAttemptAt: new Date(now.getTime() + POLL_MS) }); return "skipped"; }
  // URL comes only from trusted server configuration and the fixed role mapping.
  const url = new URL(notificationCenterPath(job.role), origin).href;
  const settingsUrl = `${url}?preferencias=1`;
  try {
    await sendNotificationEmail(smtp, {
      to: recipient.email, subject: "Novas atualizações na sua central — ConvitePlus",
      text: `Você tem novas atualizações na sua central de notificações do ConvitePlus.\n\nAcesse: ${url}\n\nVocê ativou os resumos por e-mail. Altere seus canais em: ${settingsUrl}`,
      html: `<div style="font-family:Arial,sans-serif;color:#1f2d47;max-width:560px;margin:auto;padding:24px"><h1 style="font-size:24px">Sua central tem novidades</h1><p>Você tem novas atualizações no ConvitePlus. Entre na sua conta para consultar os detalhes com segurança.</p><p><a href="${url}" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#315bb1;color:#fff;text-decoration:none">Abrir central de notificações</a></p><p style="font-size:12px;color:#64748b">Você ativou os resumos por e-mail. <a href="${settingsUrl}">Gerenciar preferências</a></p></div>`,
    });
    await NotificationDeliveryReceiptDB.updateMany({ targetKey, claimToken }, { $set: { outcome: "sent" } });
    await settle({ emailCursorAt: now, emailLastSentAt: now, emailNextAttemptAt: new Date(now.getTime() + EMAIL_GAP_MS), emailFailureCount: 0 });
    return "sent";
  } catch {
    // SMTP acknowledgement can be lost after acceptance. Keep the receipt to prevent duplicate mail.
    await NotificationDeliveryReceiptDB.updateMany({ targetKey, claimToken }, { $set: { outcome: "uncertain" } });
    await settle({ emailCursorAt: now, emailNextAttemptAt: new Date(now.getTime() + EMAIL_GAP_MS), emailFailureCount: 1 });
    return "failed";
  }
}

export async function processNotificationDeliveries(options: { limit?: number; scope?: NotificationDeliveryScope; wake?: boolean } = {}): Promise<DeliveryResult> {
  const result: DeliveryResult = { processed: 0, pushSent: 0, emailSent: 0, failed: 0 };
  await dbConnect();
  const now = new Date();
  const deadline = now.getTime() + 20_000;
  const scope = await deliveryScopeFilter(options.scope);
  const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
  const [config, smtp, origin] = await Promise.all([getVapidConfiguration(), getSmtpSettings().catch(() => null), resolveBrandOrigin()]);
  if (!config && !(smtp?.enabled && isSmtpConfigured(smtp) && origin?.startsWith("https://"))) return result;
  await NotificationDeliveryReceiptDB.init();
  // Targeted source writes wake the relevant recipients, while per-channel cooldowns still apply.
  if (options.wake && options.scope) await Promise.all([
    NotificationPushSubscriptionDB.updateMany({ ...scope, disabledAt: null }, { $min: { nextAttemptAt: now } }),
    NotificationPreferenceDB.updateMany({ ...scope, "channels.email": true }, { $min: { emailNextAttemptAt: now } }),
  ]);
  const emailConfig = smtp?.enabled && isSmtpConfigured(smtp) && origin?.startsWith("https://") ? { smtp, origin } : null;
  let pushDone = !config, emailDone = !emailConfig;
  async function nextPush() {
    if (!config || pushDone) return;
    const claimToken = randomUUID();
    const job = await NotificationPushSubscriptionDB.findOneAndUpdate({ $and: [scope, { disabledAt: null, nextAttemptAt: { $lte: now }, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }] }] }, { $set: { claimToken, leaseUntil: new Date(now.getTime() + LEASE_MS) } }, { new: true, sort: { nextAttemptAt: 1, _id: 1 } }).select("+subscriptionEncrypted").lean();
    if (!job) { pushDone = true; return; }
    result.processed += 1;
    try {
      const outcome = await processPush(job as unknown as PushJob, claimToken, config, now);
      if (outcome === "sent") result.pushSent += 1;
      if (outcome === "failed") result.failed += 1;
    } catch {
      result.failed += 1;
      await NotificationPushSubscriptionDB.updateOne({ _id: job._id, claimToken }, { $set: { leaseUntil: null, claimToken: null, nextAttemptAt: new Date(now.getTime() + POLL_MS) } });
    }
  }
  async function nextEmail() {
    if (!emailConfig || emailDone) return;
    const claimToken = randomUUID();
    const job = await NotificationPreferenceDB.findOneAndUpdate({ $and: [scope, { "channels.email": true, emailNextAttemptAt: { $lte: now }, $or: [{ emailLeaseUntil: null }, { emailLeaseUntil: { $lte: now } }] }] }, { $set: { emailClaimToken: claimToken, emailLeaseUntil: new Date(now.getTime() + LEASE_MS) } }, { new: true, sort: { emailNextAttemptAt: 1, _id: 1 } }).lean();
    if (!job) { emailDone = true; return; }
    result.processed += 1;
    try {
      const outcome = await processEmail(job as unknown as EmailJob, claimToken, emailConfig.smtp, emailConfig.origin, now);
      if (outcome === "sent") result.emailSent += 1;
      if (outcome === "failed") result.failed += 1;
    } catch {
      result.failed += 1;
      await NotificationPreferenceDB.updateOne({ _id: job._id, emailClaimToken: claimToken }, { $set: { emailLeaseUntil: null, emailClaimToken: null, emailNextAttemptAt: new Date(now.getTime() + POLL_MS) } });
    }
  }
  // Claim both independent channels in each round. A busy/slow push queue must
  // never consume the entire function budget before email gets its first turn.
  for (let index = 0; index < limit && Date.now() < deadline && !(pushDone && emailDone); index += 1) {
    const outcomes = await Promise.allSettled([nextPush(), nextEmail()]);
    if (outcomes[0].status === "rejected") { pushDone = true; result.failed += 1; }
    if (outcomes[1].status === "rejected") { emailDone = true; result.failed += 1; }
  }
  return result;
}
