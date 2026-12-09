import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import Link from "next/link";
import { AppPage } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { EventNextSteps } from "@/components/organizer/event-next-steps";
import { organizerEventReport } from "@/features/events/server/event-report";
import TicketEventDashboard from "@/components/organizer/ticket-event-dashboard";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { createInvitationToken } from "@/lib/invitation-token";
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
  if (event.ticketingMode) {
    if (!showTickets) return <PageHeader title={event.eventName} description="A gestão de inscrições está disponível para o proprietário da organização." />;
    const data = await organizerEventReport(id);
    return <AppPage as="section" className="space-y-6"><PageHeader eyebrow="Visão geral" title={event.eventName} description="Acompanhe a preparação, as inscrições e as entradas." actions={<Link href={`/organizador/eventos/${id}/relatorio`} className={buttonVariants({ variant: "outline" })}>Ver relatório</Link>} /><EventNextSteps input={data.journey} /><TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)} /></AppPage>;
  }
  const data = await organizerEventReport(id);
  return <EventDetailClient eventId={id} organizer publicationStatus={publicationStatus} publicInvitationHref={publicationStatus === "published" ? `/convite/${encodeURIComponent(id)}?token=${encodeURIComponent(createInvitationToken(id))}` : undefined} organizerIntro={<EventNextSteps input={data.journey} />} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<EventLoading />}>
      <OrganizerEventDetail params={params} />
    </Suspense>
  );
}
