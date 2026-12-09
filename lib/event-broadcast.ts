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
import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import { isSmtpConfigured, sendNotificationEmailBatch } from "@/lib/smtp";
import { isEventPublicationActive } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import { randomUUID } from "node:crypto";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import { ticketValue } from "@/lib/ticketing/settings";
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

type BroadcastEventSource = EventEmailSource & { ticketingMode?: boolean };
type CollectedRecipients = {
  event: BroadcastEventSource;
  recipients: Array<BroadcastRecipient & { accountId: string }>;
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
  } catch {
    console.error("BROADCAST_ORGANIZER_CONFIG_FAILED");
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
  } catch {
    console.error("BROADCAST_SMTP_CONFIG_FAILED");
    return { configured: false, enabled: false };
  }
}

function broadcastVariables(event: BroadcastEventSource, guestName: string, organizer: OrganizerContext) {
  const variables = buildEventEmailVariables({ event, guestName, publicAppUrl: organizer.publicAppUrl, organizerName: organizer.organizerName, organizerContact: organizer.organizerContact });
  if (event.ticketingMode) variables.link_convite = `${organizer.publicAppUrl}/ingressos/${String(event._id)}`;
  return variables;
}

function recipientMembership(event: BroadcastEventSource, recipient: CollectedRecipients["recipients"][number]) {
  return event.ticketingMode
    ? EventTicketDB.exists({ _id: recipient.id, eventId: event._id, status: { $in: ["issued", "used"] }, $or: [{ holderAccountId: recipient.accountId }, { holderAccountId: null, accountId: recipient.accountId }] })
    : RSVPDB.exists({ _id: recipient.id, eventId: event._id, accountId: recipient.accountId });
}

function buildPreview(
  event: BroadcastEventSource,
  recipient: BroadcastRecipient | undefined,
  organizer: OrganizerContext,
): BroadcastPreview {
  const guestName = recipient?.name?.trim() || "Convidado";
  return {
    guestName,
    guestEmail: recipient?.email ?? null,
    variables: broadcastVariables(event, guestName, organizer),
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
      "_id organizationId billingGrant published eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline ticketingMode",
    )
    .lean();
  if (!event) return null;
  const active = event.published !== false && (event.ticketingMode
    ? await ticketValue("TICKETING_EXPERIMENTAL") === "true" && Boolean(await EventTicketConfigDB.exists({ eventId: event._id, enabled: true, cancelledAt: null }))
    : await isEventPublicationActive(event));

  const rsvps = event.ticketingMode
    ? (await EventTicketDB.find({ eventId: event._id, status: { $in: ["issued", "used"] } }).select("_id accountId holderAccountId").lean()).map(ticket => ({ _id: ticket._id, accountId: ticket.holderAccountId ?? ticket.accountId, name: "", phone: "", status: "confirmed" }))
    : await RSVPDB.find({ eventId: event._id }).select("_id accountId name phone status").lean();

  const accountIds = rsvps
    .map((rsvp) => rsvp.accountId)
    .filter((value): value is mongoose.Types.ObjectId => Boolean(value));
  const accounts = accountIds.length
    ? await GuestAccountDB.find({ _id: { $in: accountIds }, active: { $ne: false } })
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
  const recipients: CollectedRecipients["recipients"] = [];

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
      accountId: String(rsvp.accountId),
      name: (account?.name || rsvp.name || "").trim(),
      email,
      phone: rsvp.phone ?? "",
      status: rsvp.status as GuestStatus,
    });
  }

  recipients.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return { event: event as BroadcastEventSource, recipients, excluded, active };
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
    recipients: collected.recipients.map(({ id, name, email, phone, status }) => ({ id, name, email, phone, status })),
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
  } catch {
    console.error("BROADCAST_SMTP_CONFIG_FAILED");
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
    const variables = broadcastVariables(collected.event, recipient.name, organizer);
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

  const recipientByEmail = new Map(selected.map((recipient) => [recipient.email, recipient]));
  const batchId = randomUUID();
  const claims = new Map<string, unknown>();
  await EmailNotificationDB.init();
  const results = await sendNotificationEmailBatch(smtp, payloads, async payload => {
    const recipient = recipientByEmail.get(payload.to);
    if (!recipient) return false;
    const row = await withDbTransaction(async session => {
      if (!await lockGuestForWrite(recipient.accountId, session)) return null;
      if (!await GuestAccountDB.exists({ _id: recipient.accountId, email: recipient.email, emailNotificationsEnabled: { $ne: false } }).session(session)) return null;
      if (!await recipientMembership(collected.event, recipient).session(session)) return null;
      return new EmailNotificationDB({
        eventId: collected.event._id, accountId: recipient.accountId,
        guestName: recipient.name, guestPhone: recipient.phone, email: recipient.email,
        type: "broadcast", status: "processing", attemptedAt: new Date(), attemptCount: 1,
        dedupeKey: `${String(collected.event._id)}:broadcast:${batchId}:${recipient.id}`,
      }).save({ session });
    });
    if (!row) return false;
    claims.set(payload.to, row._id);
    const recipientCurrent = await GuestAccountDB.exists({ _id: recipient.accountId, active: { $ne: false }, emailVerified: true, email: recipient.email, emailNotificationsEnabled: { $ne: false } });
    const claimCurrent = await EmailNotificationDB.exists({ _id: row._id, status: "processing", accountId: recipient.accountId, email: recipient.email });
    const membershipCurrent = await recipientMembership(collected.event, recipient);
    if (recipientCurrent && claimCurrent && membershipCurrent) return true;
    await EmailNotificationDB.updateOne({ _id: row._id, status: "processing" }, { $set: { status: "skipped", email: "", guestName: "", guestPhone: "", error: "" } });
    return false;
  });
  // Complete an existing claim only. A deletion that scrubbed the claim cannot recreate personal data after SMTP.
  for (const result of results) {
    const claim = claims.get(result.to);
    if (!claim) continue;
    try {
      await EmailNotificationDB.updateOne({ _id: claim, status: "processing" }, { $set: {
        status: result.status === "failed" ? "failed" : "sent", accepted: result.status !== "failed",
        error: result.status === "failed" ? "SMTP_DELIVERY_FAILED" : "",
      } });
    } catch { console.error("BROADCAST_RESULT_PERSISTENCE_FAILED"); }
  }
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

