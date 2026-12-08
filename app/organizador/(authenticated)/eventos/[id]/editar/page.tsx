import TicketEventForm from "@/components/organizer/ticket-event-form";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { InvitationStudio, type InvitationStudioEvent } from "@/components/organizer/invitation-studio";
import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { PageSpinner } from "@/components/ui/page-spinner";
import { featureEnabled } from "@/lib/feature-flags";
import { readGiftList } from "@/lib/gift-list";
import {
  DEFAULT_INVITATION_DESIGN,
  invitationDesignForClient,
} from "@/lib/invitation-design";
import { localDateTimeValue } from "@/lib/event-schedule";
import { getOrganizerPageEvent, requireOrganizerPage } from "@/lib/organizer-page";

async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, scope] = await Promise.all([params, requireOrganizerPage()]);
  const [event, inviteEditor] = await Promise.all([
    getOrganizerPageEvent(id),
    featureEnabled("inviteEditor"),
  ]);
  if (event.archivedAt) redirect(`/organizador/eventos/${id}`);

  if (event.ticketingMode) return <TicketEventForm initial={{ id, published:event.published===true,localCoverPending:event.localCoverPending===true,eventName: event.eventName, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, image: event.image, locationUrl: event.locationUrl ?? "", ticketDescriptionRich: event.ticketDescriptionRich, ticketDescription: event.ticketDescription ?? invitationDesignForClient(event.invitationDraft ?? event.invitationPublished)?.message ?? "", ticketCategory: event.ticketCategory ?? "", ticketAgeRating: event.ticketAgeRating ?? "", ticketEndsAt: event.ticketEndsAt ?? null }} />;
  if (!inviteEditor) {
    return (
      <section className="mx-auto max-w-3xl space-y-5">
        <OrganizerEventForm initial={{
          ...event,
          _id: id,
          published: event.published !== false,
          allowOpenList: event.allowOpenList !== false,
          allowRsvpChanges: event.allowRsvpChanges !== false,
          allowCompanions: event.allowCompanions === true,
          rsvpDeadline: event.rsvpDeadline?.toISOString() ?? null,
        }} />
      </section>
    );
  }

  const design = invitationDesignForClient(event.published !== false
    ? event.invitationPublished ?? event.invitationDraft
    : event.invitationDraft ?? event.invitationPublished,
  ) ?? DEFAULT_INVITATION_DESIGN;
  const gifts = await readGiftList(id, undefined, true);
  const initialEvent: InvitationStudioEvent = {
    id,
    invitationVersion: event.invitationVersion ?? 0,
    published: event.published !== false,
    draft: {
      occasionSelected: true,
      templateSelected: true,
      eventName: event.eventName,
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      addressOfEvent: event.addressOfEvent,
      city: event.city,
      state: event.state,
      image: event.image,
      localCoverPending: event.localCoverPending === true,
      locationUrl: event.locationUrl ?? "",
      attentionMessage: design.attentionMessage,
      allowCompanions: event.allowCompanions === true,
      maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
      allowRsvpChanges: event.allowRsvpChanges !== false,
      allowOpenList: event.allowOpenList !== false,
      rsvpDeadline: localDateTimeValue(event.rsvpDeadline),
      companionPolicy: event.companionPolicy ?? "anyone",
      companionNotice: event.companionNotice ?? "",
      design,
      gifts: gifts.map((gift) => ({
        id: gift.id,
        name: gift.name,
        description: gift.description,
        quantity: gift.quantity,
        url: gift.url,
        image: gift.image,
        kind: gift.kind, pixKey: gift.pixKey, pixQr: gift.pixQr, pixCopyPaste: gift.pixCopyPaste, suggestedAmount: gift.suggestedAmount,
        reserved: gift.reserved,
        received: gift.received,
      })),
    },
  };

  return (
    <InvitationStudio
      initialEvent={initialEvent}
      organizationId={String(scope.organizationId)}
    />
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando edição do convite" />}>
      <EditEvent params={params} />
    </Suspense>
  );
}
