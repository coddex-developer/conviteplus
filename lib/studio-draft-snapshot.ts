import { createHash } from "node:crypto";
import type { StudioDraft, StudioGiftDraft } from "@/lib/studio-draft-types";
import { DEFAULT_INVITATION_DESIGN, invitationDesignForClient } from "@/lib/invitation-design";
import { localDateTimeValue } from "@/lib/event-schedule";

type Source = Record<string, unknown>;
export function studioSnapshot(source: object, items: object[]): StudioDraft {
  const event = source as Source, gifts = items as Source[];
  const design = invitationDesignForClient(event.published !== false
    ? event.invitationPublished ?? event.invitationDraft
    : event.invitationDraft ?? event.invitationPublished) ?? DEFAULT_INVITATION_DESIGN;
  return {
    occasionSelected: true, templateSelected: true,
    eventName: String(event.eventName ?? ""), dateOfEvent: String(event.dateOfEvent ?? ""),
    timeOfEvent: String(event.timeOfEvent ?? ""), addressOfEvent: String(event.addressOfEvent ?? ""),
    city: String(event.city ?? ""), state: String(event.state ?? ""), image: String(event.image ?? ""),
    localCoverPending: event.localCoverPending === true, locationUrl: String(event.locationUrl ?? ""),
    attentionMessage: design.attentionMessage, allowCompanions: event.allowCompanions === true,
    maxCompanionsPerGuest: typeof event.maxCompanionsPerGuest === "number" ? event.maxCompanionsPerGuest : null,
    allowRsvpChanges: event.allowRsvpChanges !== false, allowOpenList: event.allowOpenList !== false,
    rsvpDeadline: localDateTimeValue(event.rsvpDeadline as Date | string | null | undefined),
    companionPolicy: ["family", "anyone", "custom", "none"].includes(String(event.companionPolicy))
      ? event.companionPolicy as StudioDraft["companionPolicy"] : "anyone",
    companionNotice: String(event.companionNotice ?? ""), design,
    gifts: [...gifts].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0) || String(a._id ?? a.id).localeCompare(String(b._id ?? b.id))).map(item => ({
      id: String(item._id ?? item.id), name: String(item.name ?? ""), description: String(item.description ?? ""),
      quantity: Number(item.quantity), url: String(item.url ?? ""), image: String(item.image ?? ""),
      kind: item.kind === "pix" ? "pix" : "physical", pixKey: String(item.pixKey ?? ""),
      pixQr: String(item.pixQr ?? ""), pixCopyPaste: String(item.pixCopyPaste ?? ""),
      suggestedAmount: Number(item.suggestedAmount ?? 0),
    } satisfies StudioGiftDraft)),
  };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, canonical(child)]));
  return value;
}

/** Reservation counters/visits do not invalidate an edit; changed public content does. */
export function studioContentFingerprint(source: object, gifts: object[]) {
  const event = source as Source;
  return createHash("sha256").update(JSON.stringify(canonical({
    published: event.published !== false, invitationVersion: event.invitationVersion ?? 0,
    snapshot: studioSnapshot(event, gifts),
  }))).digest("hex");
}
