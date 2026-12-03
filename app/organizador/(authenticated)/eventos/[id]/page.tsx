import { Suspense } from "react";
import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { getEffectivePublicationStatus } from "@/lib/event-publication-status";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import EventLoading from "./loading";

type Props = { params: Promise<{ id: string }> };

async function OrganizerEventDetail({ params }: Props) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  const publicationStatus = await getEffectivePublicationStatus(event);
  return <EventDetailClient eventId={id} organizer publicationStatus={publicationStatus} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<EventLoading />}>
      <OrganizerEventDetail params={params} />
    </Suspense>
  );
}
