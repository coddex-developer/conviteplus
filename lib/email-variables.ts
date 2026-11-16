import { formatEventDate } from "@/lib/date-format";
import type { EmailRenderVariables } from "@/lib/email-notifications";
import { createInvitationToken } from "@/lib/invitation-token";
import { formatDateTimeInTimeZone, formatEventTime } from "@/lib/timezone";

export type EventEmailSource = {
  _id: unknown;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  rsvpDeadline?: Date | null;
};

export type OrganizerSettingsSource = {
  displayName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  publicAppUrl?: string | null;
};

export function resolvePublicAppUrl(settings: OrganizerSettingsSource | null) {
  return (
    settings?.publicAppUrl ||
    process.env.PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

export function resolveOrganizerIdentity(settings: OrganizerSettingsSource | null) {
  return {
    name: settings?.displayName?.trim() || "ConvitePlus",
    contact:
      [settings?.contactEmail, settings?.contactPhone].filter(Boolean).join(" · ") ||
      "equipe do ConvitePlus",
  };
}

export function buildEventInviteUrl(publicAppUrl: string, eventId: string) {
  return `${publicAppUrl}/convite/${eventId}?token=${encodeURIComponent(
    createInvitationToken(eventId),
  )}`;
}

/** Monta as variáveis reais de um evento para um convidado específico. */
export function buildEventEmailVariables(input: {
  event: EventEmailSource;
  guestName: string;
  publicAppUrl: string;
  organizerName: string;
  organizerContact: string;
}): EmailRenderVariables {
  const eventId = String(input.event._id);
  return {
    nome_convidado: input.guestName || "convidado",
    nome_evento: input.event.eventName,
    data_evento: formatEventDate(input.event.dateOfEvent),
    horario_evento: formatEventTime(input.event.timeOfEvent),
    local_evento: `${input.event.addressOfEvent} — ${input.event.city}, ${input.event.state}`,
    prazo_confirmacao: input.event.rsvpDeadline
      ? formatDateTimeInTimeZone(input.event.rsvpDeadline)
      : "",
    link_convite: buildEventInviteUrl(input.publicAppUrl, eventId),
    link_dashboard: `${input.publicAppUrl}/guest/dashboard`,
    nome_organizador: input.organizerName,
    contato_organizador: input.organizerContact,
  };
}
