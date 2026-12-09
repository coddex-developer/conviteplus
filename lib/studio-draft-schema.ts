import { z } from "zod";
import { invitationDesignSchema } from "@/lib/invitation-design";
import { validOrganizerImage } from "@/lib/event-schema";
import { studioGiftInput } from "@/lib/gift-list";
import { isGoogleMapsUrl } from "@/lib/google-maps";

// A private draft may be incomplete. Publishing still uses the full event and
// gift validators; partial values never replace the live event.
export const studioDraftSnapshotSchema = z.object({
  occasionSelected: z.boolean(), templateSelected: z.boolean(),
  eventName: z.string().max(120), dateOfEvent: z.string().max(10), timeOfEvent: z.string().max(5),
  addressOfEvent: z.string().max(500), city: z.string().max(120), state: z.string().max(2),
  image: z.string().max(2048).refine(value => !value || validOrganizerImage(value)),
  localCoverPending: z.boolean().optional(),
  locationUrl: z.string().max(2048).refine(value => !value || isGoogleMapsUrl(value)),
  attentionMessage: z.string().max(2000), allowCompanions: z.boolean(),
  maxCompanionsPerGuest: z.number().int().min(0).max(100).nullable(),
  allowRsvpChanges: z.boolean(), allowOpenList: z.boolean(), rsvpDeadline: z.string().max(16),
  companionPolicy: z.enum(["family", "anyone", "custom", "none"]), companionNotice: z.string().max(2000),
  design: invitationDesignSchema,
  gifts: z.array(studioGiftInput).max(100),
}).strict();

export const studioDraftWriteSchema = z.object({
  version: z.number().int().nonnegative(), baseFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  snapshot: studioDraftSnapshotSchema, rebase: z.boolean().optional(),
}).strict();
export const studioDraftDiscardSchema = z.object({ version: z.number().int().nonnegative() }).strict();
