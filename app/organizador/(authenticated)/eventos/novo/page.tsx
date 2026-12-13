import { BackLink } from "@/components/ui/back-link";
import { TICKET_CREATION_PAUSED, TICKET_CREATION_MESSAGE } from "@/lib/ticketing/creation-availability";
import { ticketValue } from "@/lib/ticketing/settings";
import TicketEventForm from "@/components/organizer/ticket-event-form";
import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { InvitationStudio } from "@/components/organizer/invitation-studio";
import { Suspense } from "react";
import { EventJourneyCard } from "@/components/organizer/event-journey-card";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { featureEnabled } from "@/lib/feature-flags";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

async function NewEvent({ searchParams }: { searchParams: Promise<{ modalidade?: string }> }) {
  const scope = await requireOrganizerPage();
  const { modalidade } = await searchParams;
  const [studio, ticketFlag, owner] = await Promise.all([
    featureEnabled("inviteEditor"),
    ticketValue("TICKETING_EXPERIMENTAL"),
    OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }),
  ]);
  const ticketing = !TICKET_CREATION_PAUSED && ticketFlag === "true" && Boolean(owner);
  const unavailable = TICKET_CREATION_PAUSED ? TICKET_CREATION_MESSAGE : !owner ? "A criação de eventos com ingressos exige acesso de proprietário da organização." : "A modalidade de ingressos ainda não está disponível para esta organização.";
  if (modalidade === "ingressos" && ticketing) return <TicketEventForm draftScope={String(scope.organizationId)+":"+String(scope.userId)} />;
  if (modalidade === "convite") {
    if (studio) return <InvitationStudio organizationId={String(scope.organizationId)} />;
    return <section className="mx-auto max-w-3xl space-y-5">
      <BackLink href="/organizador/eventos/novo">Escolher outra modalidade</BackLink>
      <PageHeader title="Novo convite" description="Configure os detalhes da celebração e crie um rascunho." />
      <OrganizerEventForm />
    </section>;
  }
  return <section className="mx-auto w-full min-w-0 max-w-6xl space-y-4 sm:space-y-6" data-event-journey-picker>
    <header className="relative isolate overflow-hidden rounded-app-xl px-1 py-2 sm:px-2">
      <BackLink href="/organizador/eventos" className="mb-3">Meus eventos</BackLink>
      <h1 className="font-heading text-[clamp(1.65rem,5vw,2.5rem)] font-bold leading-tight tracking-tight text-app-ink">Novo evento</h1>
      <p className="mt-2 text-sm leading-relaxed text-app-ink-muted sm:text-base">Escolha como deseja criar seu evento.</p>
    </header>
    {modalidade === "ingressos" && !ticketing && !TICKET_CREATION_PAUSED && <p role="alert" className="rounded-xl border border-app-line p-4 text-sm">{unavailable}</p>}
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
      <EventJourneyCard kind="invitation" href="/organizador/eventos/novo?modalidade=convite" />
      <EventJourneyCard kind="ticket" comingSoon={TICKET_CREATION_PAUSED} initiallyOpen={TICKET_CREATION_PAUSED && modalidade === "ingressos"} href={ticketing ? "/organizador/eventos/novo?modalidade=ingressos" : undefined} unavailableReason={ticketing ? undefined : unavailable}/>
    </div>
    <p className="text-xs leading-relaxed text-app-ink-muted sm:text-sm">Os rascunhos não consomem créditos de publicação. A publicação e a abertura de inscrições acontecem somente depois da sua revisão.</p>
  </section>;
}
export default function Page(props: { searchParams: Promise<{ modalidade?: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando criação do evento" />}><NewEvent {...props} /></Suspense>;
}
