import { ticketValue } from "@/lib/ticketing/settings";
import { featureEnabled } from "@/lib/feature-flags";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { Suspense } from "react";
import { AppPage } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { OrganizerEventOverviewActions } from "@/components/organizer/organizer-event-report";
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
  if (event.ticketingMode) {
    const scope = await requireOrganizerPage();
    const showTickets = (await ticketValue("TICKETING_EXPERIMENTAL")) === "true" && Boolean(await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }));
    if (!showTickets) return <PageHeader title={event.eventName} description="A gestão de inscrições está disponível para o proprietário da organização." />;
    const data = await organizerEventReport(id);
    return <AppPage as="section" className="space-y-6"><PageHeader title={event.eventName} description="Acompanhe a preparação, as inscrições e as entradas." /><EventNextSteps input={data.journey} /><TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)} /><OrganizerEventOverviewActions data={data} /></AppPage>;
  }
  const data = await organizerEventReport(id);
  const organizerGuestOptions = {
    allowCompanions: event.allowCompanions === true,
    maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
    questions: invitationDesignForClient(event.invitationPublished ?? event.invitationDraft)?.questions ?? [],
    invitationsEnabled: !event.archivedAt && await featureEnabled("individualInvitations"),
  };
  return <EventDetailClient eventId={id} organizer organizerGuestOptions={organizerGuestOptions} publicationStatus={publicationStatus} publicInvitationHref={publicationStatus === "published" ? `/convite/${encodeURIComponent(id)}?token=${encodeURIComponent(createInvitationToken(id))}` : undefined} organizerIntro={publicationStatus === "published" || publicationStatus === "archived" ? undefined : <EventNextSteps input={data.journey} />} organizerActions={<OrganizerEventOverviewActions data={data} settings />} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<EventLoading />}>
      <OrganizerEventDetail params={params} />
    </Suspense>
  );
}
