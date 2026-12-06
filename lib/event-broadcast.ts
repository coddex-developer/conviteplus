import { featureEnabled } from "@/lib/feature-flags";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import {
  DEFAULT_EMAIL_BUTTON_LABEL,
  DEFAULT_EMAIL_BUTTON_URL,
  VARIABLE_NAMES,
  buildEmailHtml,
  emailBodyToHtml,
  isValidEmailButtonUrl,
} from "@/lib/email-notifications";
import {
  buildEventEmailVariables,
  resolveOrganizerIdentity,
  resolvePublicAppUrl,
  type EventEmailSource,
} from "@/lib/email-variables";
import type {
  BroadcastButton,
  BroadcastExcluded,
  BroadcastOverview,
  BroadcastPreview,
  BroadcastRecipient,
  BroadcastResult,
  GuestStatus,
} from "@/lib/event-management-types";
import dbConnect from "@/lib/mongodb";
import { isSmtpConfigured, sendNotificationEmailBatch } from "@/lib/smtp";
import { isEventPublicationActive } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import { randomUUID } from "node:crypto";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";

export const MAX_BROADCAST_RECIPIENTS = 200;

export const DEFAULT_BROADCAST_BUTTON: BroadcastButton = {
  enabled: true,
  label: DEFAULT_EMAIL_BUTTON_LABEL,
  url: DEFAULT_EMAIL_BUTTON_URL,
};

export type BroadcastUnavailableReason =
  | "event_not_found"
  | "no_recipients"
  | "smtp_disabled"
  | "smtp_not_configured"
  | "smtp_unavailable"
  | "too_many_recipients"
  | "event_inactive"
  | "invalid_button_url";

export type EventBroadcastOutcome =
  | { status: "unavailable"; reason: BroadcastUnavailableReason }
  | { status: "completed"; result: BroadcastResult };

type CollectedRecipients = {
  event: EventEmailSource;
  recipients: BroadcastRecipient[];
  excluded: BroadcastExcluded;
  active: boolean;
};

type OrganizerContext = {
  publicAppUrl: string;
  organizerName: string;
  organizerContact: string;
};

const VARIABLE_PATTERN = /\{\{\s*([a-z_]+)\s*\}\}/g;

export function extractBroadcastVariables(...values: string[]) {
  const found = new Set<string>();
  for (const value of values) {
    for (const match of value.matchAll(VARIABLE_PATTERN)) {
      found.add(match[1]);
    }
  }
  return [...found];
}

export function unknownBroadcastVariables(...values: string[]) {
  return extractBroadcastVariables(...values).filter(
    (name) => !(VARIABLE_NAMES as readonly string[]).includes(name),
  );
}

function fillVariables(template: string, variables: Record<string, string>) {
  return template.replace(VARIABLE_PATTERN, (match, name: string) =>
    name in variables ? variables[name] : match,
  );
}

async function readOrganizerContext(): Promise<OrganizerContext> {
  try {
    const settings = await getAdminSettingsRecord();
    const organizer = resolveOrganizerIdentity(settings);
    return {
      publicAppUrl: resolvePublicAppUrl(settings),
      organizerName: organizer.name,
      organizerContact: organizer.contact,
    };
  } catch (error) {
    console.error("Erro ao carregar as configurações do organizador:", error);
    const organizer = resolveOrganizerIdentity(null);
    return {
      publicAppUrl: resolvePublicAppUrl(null),
      organizerName: organizer.name,
      organizerContact: organizer.contact,
    };
  }
}


async function readSmtpStatus() {
  try {
    const smtp = await getSmtpSettings();
    return { configured: isSmtpConfigured(smtp), enabled: smtp.enabled && await featureEnabled("emailBroadcasts") };
  } catch (error) {
    console.error("Erro ao carregar as configurações de SMTP:", error);
    return { configured: false, enabled: false };
  }
}

function buildPreview(
  event: EventEmailSource,
  recipient: BroadcastRecipient | undefined,
  organizer: OrganizerContext,
): BroadcastPreview {
  const guestName = recipient?.name?.trim() || "Convidado";
  return {
    guestName,
    guestEmail: recipient?.email ?? null,
    variables: buildEventEmailVariables({
      event,
      guestName,
      publicAppUrl: organizer.publicAppUrl,
      organizerName: organizer.organizerName,
      organizerContact: organizer.organizerContact,
    }),
  };
}

/**
 * Monta a lista de convidados do evento que podem receber um aviso: apenas
 * contas com e-mail verificado e que não desativaram as notificações.
 */
async function collectRecipients(
  eventId: string,
  organizationId?: unknown,
): Promise<CollectedRecipients | null> {
  await dbConnect();
  // Com organizationId (organizador) o evento só é encontrado se pertencer à organização.
  const event = await EventDB.findOne({
    _id: eventId,
    archivedAt: null,
    ...(organizationId ? { organizationId } : {}),
  })
    .select(
      "_id organizationId billingGrant published eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline",
    )
    .lean();
  if (!event) return null;
  const active = event.published !== false && await isEventPublicationActive(event);

  const rsvps = await RSVPDB.find({ eventId: event._id })
    .select("_id accountId name phone status")
    .lean();

  const accountIds = rsvps
    .map((rsvp) => rsvp.accountId)
    .filter((value): value is mongoose.Types.ObjectId => Boolean(value));
  const accounts = accountIds.length
    ? await GuestAccountDB.find({ _id: { $in: accountIds } })
        .select("name email emailVerified emailNotificationsEnabled")
        .lean()
    : [];
  const accountById = new Map(accounts.map((account) => [String(account._id), account]));

  const excluded: BroadcastExcluded = {
    withoutEmail: 0,
    unverified: 0,
    optedOut: 0,
  };
  const seenEmails = new Set<string>();
  const recipients: BroadcastRecipient[] = [];

  for (const rsvp of rsvps) {
    const account = rsvp.accountId ? accountById.get(String(rsvp.accountId)) : undefined;
    const email = account?.email?.trim().toLowerCase() ?? "";

    if (!email) {
      excluded.withoutEmail += 1;
      continue;
    }
    if (account?.emailVerified !== true) {
      excluded.unverified += 1;
      continue;
    }
    if (account?.emailNotificationsEnabled === false) {
      excluded.optedOut += 1;
      continue;
    }
    if (seenEmails.has(email)) continue;

    seenEmails.add(email);
    recipients.push({
      id: String(rsvp._id),
      name: (account?.name || rsvp.name || "").trim(),
      email,
      phone: rsvp.phone ?? "",
      status: rsvp.status as GuestStatus,
    });
  }

  recipients.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return { event: event as EventEmailSource, recipients, excluded, active };
}

export async function getEventBroadcastOverview(
  eventId: string,
  organizationId?: unknown,
): Promise<BroadcastOverview | null> {
  const collected = await collectRecipients(eventId, organizationId);
  if (!collected) return null;

  const [smtp, organizer] = await Promise.all([
    readSmtpStatus(),
    readOrganizerContext(),
  ]);

  return {
    eventName: collected.event.eventName,
    smtp,
    recipients: collected.recipients,
    excluded: collected.excluded,
    maxRecipients: MAX_BROADCAST_RECIPIENTS,
    preview: buildPreview(collected.event, collected.recipients[0], organizer),
  };
}


export async function sendEventBroadcast(input: {
  eventId: string;
  organizationId?: unknown;
  recipientIds: string[];
  subject: string;
  message: string;
  button?: BroadcastButton;
}): Promise<EventBroadcastOutcome> {
  if (input.recipientIds.length > MAX_BROADCAST_RECIPIENTS) {
    return { status: "unavailable", reason: "too_many_recipients" };
  }

  const collected = await collectRecipients(input.eventId, input.organizationId);
  if (!collected) {
    return { status: "unavailable", reason: "event_not_found" };
  }
  if (!collected.active) {
    return { status: "unavailable", reason: "event_inactive" };
  }

  let smtp: Awaited<ReturnType<typeof getSmtpSettings>>;
  try {
    smtp = await getSmtpSettings();
  } catch (error) {
    console.error("Erro ao carregar as configurações de SMTP:", error);
    return { status: "unavailable", reason: "smtp_unavailable" };
  }
  if (!isSmtpConfigured(smtp)) {
    return { status: "unavailable", reason: "smtp_not_configured" };
  }
  if (!smtp.enabled || !(await featureEnabled("emailBroadcasts"))) {
    return { status: "unavailable", reason: "smtp_disabled" };
  }

  const idSet = new Set(input.recipientIds);
  const selected = collected.recipients.filter((recipient) =>
    idSet.has(recipient.id),
  );
  if (selected.length === 0) {
    return { status: "unavailable", reason: "no_recipients" };
  }

  const buttonEnabled = input.button?.enabled !== false;
  const buttonLabel =
    input.button?.label?.trim() || DEFAULT_BROADCAST_BUTTON.label;
  const buttonUrl = input.button?.url?.trim() || DEFAULT_BROADCAST_BUTTON.url;
  if (unknownBroadcastVariables(buttonLabel, buttonUrl).length > 0) {
    return { status: "unavailable", reason: "invalid_button_url" };
  }

  const organizer = await readOrganizerContext();
  const payloads: { to: string; subject: string; text: string; html: string }[] =
    [];

  for (const recipient of selected) {
    const variables = buildEventEmailVariables({
      event: collected.event,
      guestName: recipient.name,
      publicAppUrl: organizer.publicAppUrl,
      organizerName: organizer.organizerName,
      organizerContact: organizer.organizerContact,
    });
    const text = fillVariables(input.message, variables);
    const link = buttonEnabled
      ? fillVariables(buttonUrl, variables).trim()
      : "";
    if (buttonEnabled && !isValidEmailButtonUrl(link)) {
      return { status: "unavailable", reason: "invalid_button_url" };
    }
    payloads.push({
      to: recipient.email,
      subject: fillVariables(input.subject, variables),
      text,
      html: buildEmailHtml(emailBodyToHtml(text), link, {
        buttonLabel: fillVariables(buttonLabel, variables),
        logoOrigin: organizer.publicAppUrl,
      }),
    });
  }

  const results = await sendNotificationEmailBatch(smtp, payloads);
  const recipientByEmail = new Map(selected.map((recipient) => [recipient.email, recipient]));
  const batchId = randomUUID();
  const attemptedAt = new Date();
  // Resultado persistido por destinatário; "sent" significa aceito pelo SMTP, não entregue.
  await EmailNotificationDB.insertMany(results.flatMap((result) => {
    const recipient = recipientByEmail.get(result.to);
    if (!recipient) return [];
    return [{
      eventId: collected.event._id,
      guestName: recipient.name,
      guestPhone: recipient.phone,
      email: recipient.email,
      type: "broadcast",
      status: result.status === "failed" ? "failed" : "sent",
      accepted: result.status !== "failed",
      error: result.status === "failed" ? (result.error ?? "Não foi possível enviar o e-mail.").slice(0, 300) : "",
      attemptedAt,
      attemptCount: 1,
      dedupeKey: `${String(collected.event._id)}:broadcast:${batchId}:${recipient.id}`,
    }];
  }), { ordered: false }).catch((error) => console.error("Não foi possível registrar o histórico do aviso:", error));
  const failures = results
    .filter((result) => result.status === "failed")
    .map((result) => ({
      email: result.to,
      message: result.error ?? "Não foi possível enviar o e-mail.",
    }));

  return {
    status: "completed",
    result: {
      sent: results.length - failures.length,
      failed: failures.length,
      failures,
    },
  };
}

