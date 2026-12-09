import { ticketValue } from "@/lib/ticketing/settings";
import TicketEventForm from "@/components/organizer/ticket-event-form";
import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { InvitationStudio } from "@/components/organizer/invitation-studio";
import { Suspense } from "react";
import Link from "next/link";
import { Mail, Ticket, ArrowRight } from "lucide-react";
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
  const ticketing = ticketFlag === "true" && Boolean(owner);
  const unavailable = !owner ? "A criação de eventos com ingressos exige acesso de proprietário da organização." : "A modalidade de ingressos ainda não está disponível para esta organização.";
  if (modalidade === "ingressos" && ticketing) return <TicketEventForm draftScope={String(scope.organizationId)+":"+String(scope.userId)} />;
  if (modalidade === "convite") {
    if (studio) return <InvitationStudio organizationId={String(scope.organizationId)} />;
    return <section className="mx-auto max-w-3xl space-y-5">
      <Link href="/organizador/eventos/novo" className="text-sm font-semibold text-app-brand-ink">← Escolher outra modalidade</Link>
      <PageHeader eyebrow="Criação" title="Novo convite" description="Configure os detalhes da celebração e crie um rascunho." />
      <OrganizerEventForm />
    </section>;
  }
  const ticketCard = <><span className="grid size-12 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink"><Ticket className="size-6" aria-hidden="true"/></span><h2 className="font-heading text-xl font-bold">Evento com ingressos</h2><p className="text-sm text-app-ink-muted">Festas, shows, eventos gratuitos ou pagos, lotes, cortesias e controle de entrada com QR Code.</p></>;
  return <section className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href="/organizador/eventos" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink underline">Voltar aos eventos</Link>
    <PageHeader eyebrow="Criação" title="O que você deseja criar?" description="Escolha como as pessoas participarão do seu evento."/>
    {modalidade === "ingressos" && !ticketing && <p role="alert" className="rounded-xl border border-app-line p-4 text-sm">{unavailable}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Link href="/organizador/eventos/novo?modalidade=convite" className="flex flex-col items-start gap-3 rounded-2xl border border-app-line bg-app-surface p-6 transition hover:border-app-brand">
        <span className="grid size-12 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink"><Mail className="size-6" aria-hidden="true"/></span>
        <h2 className="font-heading text-xl font-bold">Convite digital</h2><p className="text-sm text-app-ink-muted">Casamentos, aniversários e celebrações. Confirmação de presença, acompanhantes e presentes opcionais.</p><span className="mt-auto flex items-center gap-2 pt-3 font-semibold text-app-brand-ink">Criar convite <ArrowRight className="size-4" aria-hidden="true"/></span>
      </Link>
      {ticketing ? <Link href="/organizador/eventos/novo?modalidade=ingressos" className="flex flex-col items-start gap-3 rounded-2xl border border-app-line bg-app-surface p-6 transition hover:border-app-brand">{ticketCard}<span className="mt-auto flex items-center gap-2 pt-3 font-semibold text-app-brand-ink">Criar evento com ingressos <ArrowRight className="size-4" aria-hidden="true"/></span></Link> : <article className="flex flex-col items-start gap-3 rounded-2xl border border-app-line bg-app-surface p-6">{ticketCard}<span className="mt-auto font-semibold text-app-ink-muted">Indisponível neste momento</span><p className="text-xs text-app-ink-muted">{unavailable}</p></article>}
    </div>
    <p className="text-sm text-app-ink-muted">Os rascunhos não consomem créditos de publicação. A publicação e a abertura de inscrições acontecem somente depois da sua revisão.</p>
  </section>;
}
export default function Page(props: { searchParams: Promise<{ modalidade?: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando criação do evento" />}><NewEvent {...props} /></Suspense>;
}
