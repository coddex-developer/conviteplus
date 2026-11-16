import { getAdminSettingsRecord } from "@/lib/admin-settings";
import type { EmailRenderVariables } from "@/lib/email-notifications";
import {
  buildEventEmailVariables,
  resolveOrganizerIdentity,
  resolvePublicAppUrl,
  type EventEmailSource,
} from "@/lib/email-variables";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";

export type EventEmailPreview = {
  guestName: string;
  guestEmail: string | null;
  variables: EmailRenderVariables;
};

/**
 * Reúne os dados reais do evento e de um convidado para alimentar as prévias
 * dos e-mails (modelos e avisos em massa).
 */
export async function getEventEmailPreview(
  eventId: string,
): Promise<EventEmailPreview | null> {
  await dbConnect();
  const event = await EventDB.findById(eventId)
    .select(
      "_id eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline",
    )
    .lean();
  if (!event) return null;

  const rsvp = await RSVPDB.findOne({ eventId: event._id, name: { $ne: "" } })
    .sort({ status: 1, createdAt: -1 })
    .select("name accountId phone")
    .lean();

  let guestEmail: string | null = null;
  if (rsvp) {
    const accountFilter = rsvp.accountId
      ? { _id: rsvp.accountId }
      : rsvp.phone
        ? { phone: rsvp.phone }
        : null;
    if (accountFilter) {
      const account = await GuestAccountDB.findOne(accountFilter)
        .select("email")
        .lean();
      guestEmail = account?.email?.trim() || null;
    }
  }

  const settings = await getAdminSettingsRecord();
  const organizer = resolveOrganizerIdentity(settings);
  const guestName = rsvp?.name?.trim() || "Convidado";

  return {
    guestName,
    guestEmail,
    variables: buildEventEmailVariables({
      event: event as EventEmailSource,
      guestName,
      publicAppUrl: resolvePublicAppUrl(settings),
      organizerName: organizer.name,
      organizerContact: organizer.contact,
    }),
  };
}
