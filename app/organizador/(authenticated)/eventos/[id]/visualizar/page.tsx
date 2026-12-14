import { redirect } from "next/navigation";
import { OrganizerInvitationPreview } from "@/components/organizer/organizer-invitation-preview";
import type { InvitationViewEvent } from "@/components/invitation-view";
import { DEFAULT_INVITATION_DESIGN, invitationDesignForClient } from "@/lib/invitation-design";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import { createInvitationToken } from "@/lib/invitation-token";
import { getEffectivePublicationStatus } from "@/lib/event-publication-status";
import { readGiftList } from "@/lib/gift-list";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  if (event.ticketingMode) redirect(event.published ? `/ingressos/${encodeURIComponent(id)}` : `/organizador/eventos/${encodeURIComponent(id)}/ingressos`);
  if (await getEffectivePublicationStatus(event) === "published") redirect(`/convite/${encodeURIComponent(id)}?token=${encodeURIComponent(createInvitationToken(id))}`);

  // The organizer-scoped lookup above is required before reading private data.
  const design = invitationDesignForClient(event.published !== false
    ? event.invitationPublished ?? event.invitationDraft
    : event.invitationDraft ?? event.invitationPublished) ?? DEFAULT_INVITATION_DESIGN;
  const gifts = design.giftsEnabled ? await readGiftList(id, undefined, true) : [];
  const previewEvent: InvitationViewEvent = {
    _id: id,
    invitationDesign: design,
    image: event.image || "/images/logo.png",
    eventName: event.eventName,
    dateOfEvent: event.dateOfEvent,
    timeOfEvent: event.timeOfEvent,
    addressOfEvent: event.addressOfEvent,
    city: event.city,
    state: event.state,
    locationUrl: event.locationUrl ?? "",
    allowCompanions: event.allowCompanions === true,
    maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
    companionPolicy: event.companionPolicy ?? "anyone",
    companionNotice: event.companionNotice ?? "",
    allowOpenList: event.allowOpenList !== false,
    allowRsvpChanges: event.allowRsvpChanges !== false,
    rsvpDeadline: event.rsvpDeadline?.toISOString() ?? null,
    previewGifts: gifts.map(gift => ({
      name: gift.name, description: gift.description, quantity: gift.quantity,
      kind: gift.kind, url: gift.url, image: gift.image, pixKey: gift.pixKey,
      pixQr: gift.pixQr, pixCopyPaste: gift.pixCopyPaste, suggestedAmount: gift.suggestedAmount,
    })),
  };
  return <OrganizerInvitationPreview event={previewEvent} archived={Boolean(event.archivedAt)} />;
}
