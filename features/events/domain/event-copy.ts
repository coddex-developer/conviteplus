import { z } from "zod";

export const CopyEventInput = z.object({
  eventName: z.string().trim().min(2).max(120),
  dateOfEvent: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeOfEvent: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  nonce: z.uuid().transform(value => value.toLowerCase()),
}).strict();
export type CopyEventInput = z.infer<typeof CopyEventInput>;

/** Deliberate allowlist: publication, entitlements, counters and identities never transfer. */
export function eventCopyFields(source: Record<string, unknown>, input: CopyEventInput) {
  const fields: Record<string, unknown> = {};
  for (const field of ["image", "addressOfEvent", "city", "state", "locationUrl", "companionPolicy", "companionNotice", "allowCompanions", "maxCompanionsPerGuest", "allowRsvpChanges", "allowOpenList", "ticketDescription", "ticketDescriptionRich", "ticketCategory", "ticketAgeRating"]) {
    if (Object.hasOwn(source, field)) fields[field] = source[field];
  }
  return { ...fields, eventName: input.eventName, dateOfEvent: input.dateOfEvent, timeOfEvent: input.timeOfEvent,
    published: false, emailNotificationsEnabled: false, guests: [], rsvpDeadline: null, ticketEndsAt: null,
    ticketingMode: source.ticketingMode === true, localCoverPending: source.localCoverPending === true,
  };
}

export class EventCopyError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) { super(message); }
}
