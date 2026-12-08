import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { getEffectivePublicationStatus } from "@/lib/event-publication-status";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import EventLoading from "./loading";

type Props = { params: Promise<{ id: string }> };

async function OrganizerEventDetail({ params }: Props) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  const publicationStatus = await getEffectivePublicationStatus(event);
  const scope = await requireOrganizerPage();
  const showTickets = (await ticketValue("TICKETING_EXPERIMENTAL")) === "true" && Boolean(await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }));
  if (event.ticketingMode && showTickets && !event.archivedAt) redirect(`/organizador/eventos/${encodeURIComponent(id)}/ingressos`);
  return <>
    <EventDetailClient eventId={id} organizer publicationStatus={publicationStatus} />
  </>;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<EventLoading />}>
      <OrganizerEventDetail params={params} />
    </Suspense>
  );
}
