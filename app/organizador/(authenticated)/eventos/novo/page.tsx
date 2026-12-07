import { ticketValue } from "@/lib/ticketing/settings";
import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { InvitationStudio } from "@/components/organizer/invitation-studio";
import { Suspense } from "react";
import Link from "next/link";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { featureEnabled } from "@/lib/feature-flags";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

async function NewEvent({ searchParams }: { searchParams: Promise<{ modalidade?: string }> }) {
  const scope = await requireOrganizerPage();
  const { modalidade } = await searchParams;
  const studio = await featureEnabled("inviteEditor");
  const ticketing = studio && (await ticketValue("TICKETING_EXPERIMENTAL")) === "true" && Boolean(await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }));
  if (ticketing && modalidade !== "convite" && modalidade !== "ingressos") return <section className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7"><PageHeader eyebrow="Criação" title="O que você deseja criar?" description="Escolha como as pessoas participarão do seu evento." /><div className="grid gap-4 sm:grid-cols-2"><Link href="/organizador/eventos/novo?modalidade=convite" className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-6"><h2 className="font-heading text-xl font-bold">Convite digital</h2><p>Casamentos, aniversários e celebrações. Confirmação de presença, acompanhantes e presentes opcionais.</p><span className="font-semibold text-app-brand-ink">Criar convite →</span></Link><Link href="/organizador/eventos/novo?modalidade=ingressos" className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-6"><h2 className="font-heading text-xl font-bold">Evento com ingressos</h2><p>Inscrições gratuitas, lotes pagos de teste ou cortesias. Capacidade, horários, carteira digital e portaria QR.</p><span className="font-semibold text-app-brand-ink">Criar evento com ingressos →</span></Link></div><p className="text-sm text-app-ink-muted">Os rascunhos não consomem créditos de publicação. Eventos pagos permanecem no sandbox até homologação.</p></section>;
  if (studio) return <InvitationStudio key={ticketing && modalidade === "ingressos" ? "ticket" : "invite"} organizationId={String(scope.organizationId)} ticketingEnabled={ticketing} ticketMode={ticketing && modalidade === "ingressos"} />;
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Criação" title="Novo evento" description="Configure os detalhes da celebração e crie um rascunho." />
      <OrganizerEventForm />
    </section>
  );
}

export default function Page(props: { searchParams: Promise<{ modalidade?: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando criação do evento" />}><NewEvent {...props} /></Suspense>;
}
