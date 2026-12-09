import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import {
  isSmtpConfigured,
  sendNotificationEmail,
} from "@/lib/smtp";
import {
  DEFAULT_EMAIL_TEMPLATES,
  renderEmailTemplate,
  resolveEventTemplate,
  type EmailTemplateKey,
  type EmailRenderVariables,
} from "@/lib/email-notifications";
import {
  buildEventEmailVariables,
  resolveOrganizerIdentity,
  resolvePublicAppUrl,
} from "@/lib/email-variables";
import { dateStringInTimeZone, parseEventDateTime } from "@/lib/timezone";
import { featureEnabled } from "@/lib/feature-flags";
import { isEventPublicationActive } from "@/lib/billing";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";

const MAX_ATTEMPTS = 3;

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

type GuestEmailInfo = {
  email: string | null;
  emailVerified: boolean;
  emailNotificationsEnabled: boolean;
};

type SendDecision =
  | { kind: "none" }
  | { kind: "send"; type: EmailNotificationKey }
  | { kind: "skip"; type: EmailNotificationKey; reason: string };

export type EmailNotificationKey =
  | "confirmed_reminder"
  | "maybe_reminder"
  | "maybe_final_reminder"
  | "declined_followup";

export type EmailCycleResult = {
  ran: boolean;
  reason?: string;
  sent: number;
  failed: number;
  skipped: number;
  alreadySent: number;
  warnings: string[];
};

function decideForConfirmed(
  eventDateTime: Date,
  now: number,
  confirmedDays: number,
): SendDecision {
  if (now >= eventDateTime.getTime()) return { kind: "none" };
  const windowStart =
    eventDateTime.getTime() - confirmedDays * 24 * 60 * 60 * 1000;
  if (now >= windowStart) return { kind: "send", type: "confirmed_reminder" };
  return { kind: "none" };
}

function decideForMaybe(
  deadline: Date,
  now: number,
  maybeDays: number,
  finalDays: number,
): SendDecision {
  if (now >= deadline.getTime()) return { kind: "none" };
  const finalWindow = deadline.getTime() - finalDays * 24 * 60 * 60 * 1000;
  const mainWindow = deadline.getTime() - maybeDays * 24 * 60 * 60 * 1000;
  if (now >= finalWindow) {
    return { kind: "send", type: "maybe_final_reminder" };
  }
  if (now >= mainWindow) {
    return { kind: "send", type: "maybe_reminder" };
  }
  return { kind: "none" };
}

async function attemptSend(input: {
  accountId: string;
  eventId: string;
  guestName: string;
  guestPhone: string;
  email: string;
  type: EmailNotificationKey;
  dedupeKey: string;
  previousKey?: string;
  subject: string;
  text: string;
  html: string;
  smtp: {
    fromEmail: string;
    fromName: string;
    host: string;
    port: number;
    encryption: "ssl" | "starttls";
    username: string;
    password: string;
  };
}): Promise<"sent" | "failed" | "already_sent" | "exhausted" | "skipped"> {
  const previous = input.previousKey
    ? await EmailNotificationDB.findOne({ dedupeKey: input.previousKey }).select("status").lean()
    : null;
  if (previous?.status === "sent") return "already_sent";

  const attemptedAt = new Date();
  let row;
  try {
    row = await withDbTransaction(async session => {
      if (!await lockGuestForWrite(input.accountId, session)) return null;
      if (!await GuestAccountDB.exists({ _id: input.accountId, email: input.email, emailNotificationsEnabled: { $ne: false } }).session(session)) return null;
      const claimed = await EmailNotificationDB.findOneAndUpdate({
        dedupeKey: input.dedupeKey, status: { $in: ["pending", "failed"] }, attemptCount: { $lt: MAX_ATTEMPTS },
      }, {
        $set: { status: "processing", attemptedAt, accountId: input.accountId }, $inc: { attemptCount: 1 },
      }, { new: true, session });
      if (claimed) return claimed;
      const [created] = await EmailNotificationDB.create([{
        eventId: input.eventId, accountId: input.accountId, guestName: input.guestName, guestPhone: input.guestPhone,
        email: input.email, type: input.type, status: "processing", dedupeKey: input.dedupeKey,
        attemptedAt, attemptCount: 1,
      }], { session });
      return created;
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) return "already_sent";
    throw error;
  }
  if (!row) return "skipped";
  // Recheck immediately before external IO. A message already accepted by SMTP cannot be recalled.
  const recipient = await GuestAccountDB.exists({ _id: input.accountId, active: { $ne: false }, email: input.email, emailVerified: true, emailNotificationsEnabled: { $ne: false } });
  const stillClaimed = await EmailNotificationDB.exists({ _id: row._id, status: "processing", accountId: input.accountId, email: input.email, attemptedAt });
  if (!recipient || !stillClaimed) {
    await EmailNotificationDB.updateOne({ _id: row._id, status: "processing" }, { $set: { status: "skipped", email: "", guestName: "", guestPhone: "", error: "" } });
    return "skipped";
  }

  let status: "sent" | "failed" | "unknown" = "sent";
  let message = "";
  try {
    await sendNotificationEmail(input.smtp, { to: input.email, subject: input.subject, text: input.text, html: input.html });
  } catch (error) {
    const smtpError = error && typeof error === "object"
      ? error as { code?: string; responseCode?: number; command?: string }
      : {};
    const declined = typeof smtpError.responseCode === "number" && smtpError.responseCode >= 400;
    const beforeDelivery = smtpError.command && ["CONN", "EHLO", "AUTH", "MAIL FROM", "RCPT TO"].includes(smtpError.command);
    status = declined || beforeDelivery ? "failed" : "unknown";
    message = "SMTP_DELIVERY_FAILED";
  }
  await EmailNotificationDB.updateOne({ _id: row._id, status: "processing" }, {
    $set: { status, accepted: status === "sent", error: message },
  });
  return status === "sent" ? "sent" : "failed";
}

async function recordSkip(input: {
  accountId?: string;
  eventId: string;
  guestName: string;
  guestPhone: string;
  email: string;
  type: EmailNotificationKey;
  reason: string;
  recipientId?: string;
}) {
  const dedupeKey = `${input.eventId}:${input.recipientId ?? input.guestPhone}:${input.type}:skip`;
  const value = {
    eventId: input.eventId, accountId: input.accountId ?? null,
    guestName: input.accountId ? input.guestName : "", guestPhone: input.accountId ? input.guestPhone : "",
    email: input.accountId ? input.email : "", type: input.type, status: "skipped", error: input.reason,
    dedupeKey, attemptCount: 0,
  };
  try {
    if (input.accountId) await withDbTransaction(async session => {
      if (!await lockGuestForWrite(input.accountId!, session, false)) return;
      await EmailNotificationDB.create([value], { session });
    });
    else await EmailNotificationDB.create(value);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
}

function buildVariables(input: {
  guestName: string;
  event: {
    _id: unknown;
    eventName: string;
    dateOfEvent: string;
    timeOfEvent: string;
    addressOfEvent: string;
    city: string;
    state: string;
    rsvpDeadline?: Date | null;
  };
  publicAppUrl: string;
  organizerName: string;
  organizerContact: string;
}): EmailRenderVariables {
  return buildEventEmailVariables(input);
}

export async function runEmailNotificationCycle(): Promise<EmailCycleResult> {
  await dbConnect();

  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) {
    return {
      ran: false,
      reason: "smtp_not_configured",
      sent: 0,
      failed: 0,
      skipped: 0,
      alreadySent: 0,
      warnings: [],
    };
  }
  if (!smtp.enabled || !(await featureEnabled("emailReminders"))) {
    return {
      ran: false,
      reason: "disabled",
      sent: 0,
      failed: 0,
      skipped: 0,
      alreadySent: 0,
      warnings: [],
    };
  }

  const settings = await getAdminSettingsRecord();

  const publicAppUrl = resolvePublicAppUrl(settings);
  const organizer = resolveOrganizerIdentity(settings);
  const organizerName = organizer.name;
  const organizerContact = organizer.contact;

  // Migração única: copia os intervalos globais antigos para eventos que ainda
  // não possuem intervalos próprios (idempotente, sem sobrescrever eventos já configurados).
  await EventDB.updateMany(
    { emailConfirmedReminderDays: { $exists: false } },
    {
      $set: {
        emailConfirmedReminderDays: settings?.emailConfirmedReminderDays ?? 1,
        emailMaybeReminderDays: settings?.emailMaybeReminderDays ?? 3,
        emailMaybeFinalReminderDays: settings?.emailMaybeFinalReminderDays ?? 1,
      },
    },
  );

  await EmailNotificationDB.updateMany({ status: "processing", attemptedAt: { $lt: new Date(Date.now() - 15 * 60_000) } },
    { $set: { status: "unknown", error: "Envio sem confirmação. Confira o histórico no provedor." } });
  const todayStr = dateStringInTimeZone();
  const events = await EventDB.find({ dateOfEvent: { $gte: todayStr }, archivedAt: null })
    .select(
      "_id organizationId billingGrant published eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline emailNotificationsEnabled emailTemplatesCustom emailTemplates emailConfirmedReminderDays emailMaybeReminderDays emailMaybeFinalReminderDays allowRsvpChanges",
    )
    .lean();

  const now = Date.now();
  const result: EmailCycleResult = {
    ran: true,
    sent: 0,
    failed: 0,
    skipped: 0,
    alreadySent: 0,
    warnings: [],
  };

  for (const event of events) {
    if (event.emailNotificationsEnabled === false) continue;
    // Lembretes do convite só saem com publicação efetivamente ativa (não despublicado, expirado ou suspenso).
    if (event.published === false || !(await isEventPublicationActive(event))) continue;

    const confirmedDays = event.emailConfirmedReminderDays ?? 1;
    const maybeDays = event.emailMaybeReminderDays ?? 3;
    const finalDays = event.emailMaybeFinalReminderDays ?? 1;

    const eventDateTime = parseEventDateTime(
      event.dateOfEvent,
      event.timeOfEvent,
    );

    const rsvps = await RSVPDB.find({ eventId: event._id }).lean();
    if (rsvps.length === 0) continue;

    const accountIds = rsvps.flatMap((rsvp) => rsvp.accountId ? [rsvp.accountId] : []);
    const accounts = await GuestAccountDB.find({ _id: { $in: accountIds }, active: { $ne: false } })
      .select("phone email emailVerified emailNotificationsEnabled")
      .lean();
    const accountById = new Map<string, GuestEmailInfo>(
      accounts.map((account) => [
        String(account._id),
        {
          email: account.email ?? null,
          emailVerified: account.emailVerified === true,
          emailNotificationsEnabled: account.emailNotificationsEnabled !== false,
        },
      ]),
    );

    for (const rsvp of rsvps) {
      let decision: SendDecision = { kind: "none" };

      if (rsvp.status === "confirmed") {
        if (!eventDateTime) continue;
        decision = decideForConfirmed(eventDateTime, now, confirmedDays);
      } else if (rsvp.status === "maybe" || rsvp.status === "pending") {
        if (rsvp.status === "maybe" && event.allowRsvpChanges === false) continue;
        if (!event.rsvpDeadline) {
          if (!result.warnings.includes(String(event._id))) {
            result.warnings.push(String(event._id));
          }
          continue;
        }
        decision = decideForMaybe(event.rsvpDeadline, now, maybeDays, finalDays);
      } else {
        continue;
      }

      if (decision.kind === "none") continue;

      const account = accountById.get(String(rsvp.accountId));
      const email = account?.email ?? null;

      if (!email || account?.emailVerified !== true) {
        await recordSkip({
          accountId: rsvp.accountId ? String(rsvp.accountId) : undefined,
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone ?? "",
          recipientId: String(rsvp._id),
          email: email || "",
          type: decision.type,
          reason: account?.email
            ? "E-mail do convidado ainda não verificado"
            : "Convidado sem endereço de e-mail cadastrado",
        });
        result.skipped += 1;
        continue;
      }

      if (account?.emailNotificationsEnabled === false) {
        await recordSkip({
          accountId: rsvp.accountId ? String(rsvp.accountId) : undefined,
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone ?? "",
          recipientId: String(rsvp._id),
          email,
          type: decision.type,
          reason: "Convidado optou por não receber notificações por e-mail",
        });
        result.skipped += 1;
        continue;
      }

      const templateKey: EmailTemplateKey =
        decision.type === "confirmed_reminder" ? "confirmed" : "maybe";
      const isDeadlineReminder = decision.type === "maybe_reminder" || decision.type === "maybe_final_reminder";
      const isFinal = decision.type === "maybe_final_reminder";
      const template = rsvp.status === "pending" && isDeadlineReminder
        ? {
            subject: isFinal ? "Último dia para confirmar sua presença!" : "Você ainda não respondeu ao convite",
            body: "Olá, {{nome_convidado}}!\n\nVocê ainda não respondeu ao convite para **{{nome_evento}}**, no dia {{data_evento}}.\n\nO prazo de confirmação termina em {{prazo_confirmacao}}.\n\nAcesse sua área de convidado para registrar sua resposta.",
          }
        : resolveEventTemplate(
            event,
            templateKey,
            isFinal ? { ...DEFAULT_EMAIL_TEMPLATES.maybe, subject: "Último prazo: confirme sua presença antes do encerramento!" } : DEFAULT_EMAIL_TEMPLATES[templateKey],
          );

      let rendered;
      try {
        rendered = renderEmailTemplate(
          template,
          { ...buildVariables({
            guestName: rsvp.name,
            event,
            publicAppUrl,
            organizerName,
            organizerContact,
          }), link_convite: publicAppUrl + "/convidado" },
        );
      } catch {
        await recordSkip({
          accountId: rsvp.accountId ? String(rsvp.accountId) : undefined,
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone ?? "",
          recipientId: String(rsvp._id),
          email,
          type: decision.type,
          reason: "NOTIFICATION_TEMPLATE_INVALID",
        });
        result.skipped += 1;
        continue;
      }

      const dedupeKey = `${String(event._id)}:rsvp:${rsvp._id}:${decision.type}`;
      const outcome = await attemptSend({
        accountId: String(rsvp.accountId),
        eventId: String(event._id),
        guestName: rsvp.name,
        guestPhone: rsvp.phone ?? "",
          email,
        type: decision.type,
        dedupeKey,
        previousKey: rsvp.phone ? `${event._id}:${rsvp.phone}:${decision.type}` : undefined,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        smtp,
      });

      if (outcome === "sent") result.sent += 1;
      else if (outcome === "failed") result.failed += 1;
      else if (outcome === "already_sent") result.alreadySent += 1;
      else if (outcome === "skipped") result.skipped += 1;
    }
  }

  return result;
}

export async function sendDeclinedFollowUp(input: {
  eventId: string;
  phone: string;
  accountId?: string;
  guestName: string;
}): Promise<"sent" | "failed" | "already_sent" | "skipped" | "disabled" | "exhausted"> {
  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) return "disabled";
  if (!smtp.enabled || !(await featureEnabled("emailReminders"))) return "disabled";
  if (!input.accountId) return "skipped";

  const event = await EventDB.findOne({ _id: input.eventId, archivedAt: null })
    .select(
      "_id organizationId billingGrant published eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline emailNotificationsEnabled emailTemplatesCustom emailTemplates",
    )
    .lean();
  if (!event || event.emailNotificationsEnabled === false) return "disabled";
  if (event.published === false || !(await isEventPublicationActive(event))) return "disabled";

  const account = await GuestAccountDB.findById(input.accountId)
    .select("phone email emailVerified emailNotificationsEnabled")
    .lean();
  const email = account?.email ?? null;

  if (!email || account?.emailVerified !== true) {
    await recordSkip({
      accountId: input.accountId,
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.phone,
      email: email || "",
      type: "declined_followup",
      reason: account?.email
        ? "E-mail do convidado ainda não verificado"
        : "Convidado sem endereço de e-mail cadastrado",
    });
    return "skipped";
  }

  if (account?.emailNotificationsEnabled === false) {
    await recordSkip({
      accountId: input.accountId,
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.phone,
      email,
      type: "declined_followup",
      reason: "Convidado optou por não receber notificações por e-mail",
    });
    return "skipped";
  }

  const settings = await getAdminSettingsRecord();

  const publicAppUrl = resolvePublicAppUrl(settings);
  const organizerIdentity = resolveOrganizerIdentity(settings);

  const template = resolveEventTemplate(
    event,
    "declined",
    DEFAULT_EMAIL_TEMPLATES.declined,
  );

  let rendered;
  try {
    rendered = renderEmailTemplate(
      template,
      buildVariables({
        guestName: input.guestName,
        event,
        publicAppUrl,
        organizerName: organizerIdentity.name,
        organizerContact: organizerIdentity.contact,
      }),
    );
  } catch {
    await recordSkip({
      accountId: input.accountId,
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.phone,
      email,
      type: "declined_followup",
      reason: "NOTIFICATION_TEMPLATE_INVALID",
    });
    return "skipped";
  }

  const dedupeKey = `${input.eventId}:account:${input.accountId}:declined_followup`;
  return attemptSend({
    accountId: input.accountId,
    eventId: input.eventId,
    guestName: input.guestName,
    guestPhone: input.phone,
    email,
    type: "declined_followup",
    dedupeKey,
    previousKey: input.phone ? `${input.eventId}:${input.phone}:declined_followup` : undefined,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smtp,
  });
}

