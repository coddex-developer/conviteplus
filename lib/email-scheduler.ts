import dbConnect from "@/lib/mongodb";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import {
  isSmtpConfigured,
  sendNotificationEmail,
  describeSmtpError,
} from "@/lib/smtp";
import {
  DEFAULT_EMAIL_TEMPLATES,
  renderEmailTemplate,
  resolveEventTemplate,
  type EmailTemplateKey,
  type EmailRenderVariables,
} from "@/lib/email-notifications";
import { formatEventDate } from "@/lib/date-format";
import {
  dateStringInTimeZone,
  formatDateTimeInTimeZone,
  formatEventTime,
  parseEventDateTime,
} from "@/lib/timezone";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import EmailNotificationTemplateDB from "@/models/EmailNotificationTemplateDB";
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
  if (now > deadline.getTime()) return { kind: "none" };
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
  eventId: string;
  guestName: string;
  guestPhone: string;
  email: string;
  type: EmailNotificationKey;
  dedupeKey: string;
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
}): Promise<"sent" | "failed" | "already_sent" | "exhausted"> {
  const existing = await EmailNotificationDB.findOne({
    dedupeKey: input.dedupeKey,
  }).lean();

  if (existing?.status === "sent") return "already_sent";
  if (
    existing?.status === "failed" &&
    (existing.attemptCount ?? 0) >= MAX_ATTEMPTS
  ) {
    return "exhausted";
  }

  let record;
  if (existing) {
    record = await EmailNotificationDB.findByIdAndUpdate(
      existing._id,
      { $set: { status: "pending" }, $inc: { attemptCount: 1 } },
      { new: true },
    );
  } else {
    try {
      record = await EmailNotificationDB.create({
        eventId: input.eventId,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        email: input.email,
        type: input.type,
        status: "pending",
        dedupeKey: input.dedupeKey,
        attemptCount: 0,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) return "already_sent";
      throw error;
    }
  }

  try {
    await sendNotificationEmail(input.smtp, {
      to: input.email,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    record.status = "sent";
    record.accepted = true;
    record.error = "";
    record.attemptedAt = new Date();
    await record.save();
    return "sent";
  } catch (error) {
    record.status = "failed";
    record.error = describeSmtpError(error);
    record.attemptedAt = new Date();
    await record.save();
    return "failed";
  }
}

async function recordSkip(input: {
  eventId: string;
  guestName: string;
  guestPhone: string;
  email: string;
  type: EmailNotificationKey;
  reason: string;
}) {
  const dedupeKey = `${input.eventId}:${input.guestPhone}:${input.type}:skip`;
  try {
    await EmailNotificationDB.create({
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.guestPhone,
      email: input.email,
      type: input.type,
      status: "skipped",
      error: input.reason,
      dedupeKey,
      attemptCount: 0,
    });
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
  const eventId = String(input.event._id);
  const deadline = input.event.rsvpDeadline
    ? formatDateTimeInTimeZone(input.event.rsvpDeadline)
    : "";
  return {
    nome_convidado: input.guestName,
    nome_evento: input.event.eventName,
    data_evento: formatEventDate(input.event.dateOfEvent),
    horario_evento: formatEventTime(input.event.timeOfEvent),
    local_evento: `${input.event.addressOfEvent} — ${input.event.city}, ${input.event.state}`,
    prazo_confirmacao: deadline,
    link_convite: `${input.publicAppUrl}/convite/${eventId}`,
    link_dashboard: `${input.publicAppUrl}/guest/dashboard`,
    nome_organizador: input.organizerName,
    contato_organizador: input.organizerContact,
  };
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
  if (!smtp.enabled) {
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

  const [settings, templateRecord] = await Promise.all([
    getAdminSettingsRecord(),
    EmailNotificationTemplateDB.findOne({ key: "primary" }).lean(),
  ]);

  const confirmedDays = settings?.emailConfirmedReminderDays ?? 1;
  const maybeDays = settings?.emailMaybeReminderDays ?? 3;
  const finalDays = settings?.emailMaybeFinalReminderDays ?? 1;
  const publicAppUrl =
    settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "http://localhost:3000";
  const organizerName = settings?.displayName?.trim() || "ConvitePlus";
  const organizerContact =
    [settings?.contactEmail, settings?.contactPhone].filter(Boolean).join(" · ") ||
    "equipe do ConvitePlus";

  const globalTemplates = {
    confirmed: templateRecord?.confirmed?.subject
      ? {
          subject: templateRecord.confirmed.subject,
          body: templateRecord.confirmed.body,
        }
      : DEFAULT_EMAIL_TEMPLATES.confirmed,
    maybe: templateRecord?.maybe?.subject
      ? { subject: templateRecord.maybe.subject, body: templateRecord.maybe.body }
      : DEFAULT_EMAIL_TEMPLATES.maybe,
    declined: templateRecord?.declined?.subject
      ? {
          subject: templateRecord.declined.subject,
          body: templateRecord.declined.body,
        }
      : DEFAULT_EMAIL_TEMPLATES.declined,
  };

  const todayStr = dateStringInTimeZone();
  const events = await EventDB.find({ dateOfEvent: { $gte: todayStr } })
    .select(
      "_id eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline emailNotificationsEnabled emailTemplatesCustom emailTemplates",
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

    const eventDateTime = parseEventDateTime(
      event.dateOfEvent,
      event.timeOfEvent,
    );

    const rsvps = await RSVPDB.find({ eventId: event._id }).lean();
    if (rsvps.length === 0) continue;

    const phones = [...new Set(rsvps.map((rsvp) => rsvp.phone).filter(Boolean))];
    const accounts = await GuestAccountDB.find({ phone: { $in: phones } })
      .select("phone email emailVerified emailNotificationsEnabled")
      .lean();
    const accountByPhone = new Map<string, GuestEmailInfo>(
      accounts.map((account) => [
        account.phone,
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
      } else if (rsvp.status === "maybe") {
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

      const account = accountByPhone.get(rsvp.phone);
      const email = account?.email ?? null;

      if (!email || account?.emailVerified !== true) {
        await recordSkip({
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone,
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
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone,
          email,
          type: decision.type,
          reason: "Convidado optou por não receber notificações por e-mail",
        });
        result.skipped += 1;
        continue;
      }

      const templateKey: EmailTemplateKey =
        decision.type === "confirmed_reminder" ? "confirmed" : "maybe";
      const template = resolveEventTemplate(
        event,
        templateKey,
        globalTemplates[templateKey],
      );

      let rendered;
      try {
        rendered = renderEmailTemplate(
          template,
          buildVariables({
            guestName: rsvp.name,
            event,
            publicAppUrl,
            organizerName,
            organizerContact,
          }),
        );
      } catch (error) {
        await recordSkip({
          eventId: String(event._id),
          guestName: rsvp.name,
          guestPhone: rsvp.phone,
          email,
          type: decision.type,
          reason: error instanceof Error ? error.message : "Modelo inválido",
        });
        result.skipped += 1;
        continue;
      }

      const dedupeKey = `${String(event._id)}:${rsvp.phone}:${decision.type}`;
      const outcome = await attemptSend({
        eventId: String(event._id),
        guestName: rsvp.name,
        guestPhone: rsvp.phone,
        email,
        type: decision.type,
        dedupeKey,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        smtp,
      });

      if (outcome === "sent") result.sent += 1;
      else if (outcome === "failed") result.failed += 1;
      else if (outcome === "already_sent") result.alreadySent += 1;
    }
  }

  return result;
}

export async function sendDeclinedFollowUp(input: {
  eventId: string;
  phone: string;
  guestName: string;
}): Promise<"sent" | "failed" | "already_sent" | "skipped" | "disabled" | "exhausted"> {
  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) return "disabled";
  if (!smtp.enabled) return "disabled";

  const event = await EventDB.findById(input.eventId)
    .select(
      "_id eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline emailNotificationsEnabled emailTemplatesCustom emailTemplates",
    )
    .lean();
  if (!event || event.emailNotificationsEnabled === false) return "disabled";

  const account = await GuestAccountDB.findOne({ phone: input.phone })
    .select("phone email emailVerified emailNotificationsEnabled")
    .lean();
  const email = account?.email ?? null;

  if (!email || account?.emailVerified !== true) {
    await recordSkip({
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
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.phone,
      email,
      type: "declined_followup",
      reason: "Convidado optou por não receber notificações por e-mail",
    });
    return "skipped";
  }

  const [settings, templateRecord] = await Promise.all([
    getAdminSettingsRecord(),
    EmailNotificationTemplateDB.findOne({ key: "primary" }).lean(),
  ]);

  const publicAppUrl =
    settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "http://localhost:3000";
  const organizerName = settings?.displayName?.trim() || "ConvitePlus";
  const organizerContact =
    [settings?.contactEmail, settings?.contactPhone].filter(Boolean).join(" · ") ||
    "equipe do ConvitePlus";

  const globalDeclined = templateRecord?.declined?.subject
    ? { subject: templateRecord.declined.subject, body: templateRecord.declined.body }
    : DEFAULT_EMAIL_TEMPLATES.declined;
  const template = resolveEventTemplate(event, "declined", globalDeclined);

  let rendered;
  try {
    rendered = renderEmailTemplate(
      template,
      buildVariables({
        guestName: input.guestName,
        event,
        publicAppUrl,
        organizerName,
        organizerContact,
      }),
    );
  } catch (error) {
    await recordSkip({
      eventId: input.eventId,
      guestName: input.guestName,
      guestPhone: input.phone,
      email,
      type: "declined_followup",
      reason: error instanceof Error ? error.message : "Modelo inválido",
    });
    return "skipped";
  }

  const dedupeKey = `${input.eventId}:${input.phone}:declined_followup`;
  return attemptSend({
    eventId: input.eventId,
    guestName: input.guestName,
    guestPhone: input.phone,
    email,
    type: "declined_followup",
    dedupeKey,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smtp,
  });
}

