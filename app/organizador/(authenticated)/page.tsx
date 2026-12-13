import { CreditOdometer } from "@/components/organizer/credit-odometer";
import { CreditCoins } from "@/components/ui/credit-coins";
import { PlanArtwork } from "@/components/billing/plan-artwork";
import Link from "next/link";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { ArrowRight, CalendarDays, CircleCheck, FilePenLine, Plus, Rocket, UsersRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
import { upcomingOrganizerEvents } from "@/features/events/server/organizer-events-query";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { DashboardWelcome, DashboardMetric } from "@/components/dashboard/dashboard-welcome";
import UserDB from "@/models/UserDB";
import { EmptyState } from "@/components/ui/empty-state";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";

async function OrganizerOverview() {
  const scope = await requireOrganizerPage();
  const match = { organizationId: scope.organizationId, archivedAt: null };
  const [active, published, recent, drafts, billing, confirmations, user] = await Promise.all([
    EventDB.countDocuments(match),
    EventDB.countDocuments({ ...match, published: { $ne: false } }),
    upcomingOrganizerEvents(scope),
    EventDB.find({ ...match, published: false }).select("eventName").sort({ updatedAt: -1 }).limit(3).lean(),
    getOrganizerBillingSummary(String(scope.organizationId)),
    EventDB.aggregate<{ eventName: string; eventId: string; guestName: string; _id: string }>([
      { $match: match },
      { $lookup: { from: RSVPDB.collection.name, localField: "_id", foreignField: "eventId", as: "responses",
        pipeline: [{ $match: { status: "confirmed" } }, { $sort: { updatedAt: -1 } }, { $limit: 5 }, { $project: { name: 1, updatedAt: 1 } }] } },
      { $unwind: "$responses" },
      { $sort: { "responses.updatedAt": -1 } },
      { $limit: 5 },
      { $project: { _id: "$responses._id", eventId: "$_id", eventName: 1, guestName: "$responses.name" } },
    ]),
    UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name").lean(),
  ]);
  const { used, limit } = billing.monthlyUsage;
  const monthlyActive = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  const hasCredits = billing.availableCredits > 0;
  return (
    <AppPage as="section" className="space-y-5 sm:space-y-7">
      <DashboardWelcome role="organizer" name={user?.name}>
        <Link href="/organizador/eventos/novo" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-app-brand px-3.5 text-sm font-semibold text-app-brand-fg hover:bg-app-brand-strong"><Plus aria-hidden="true" className="size-4" />Criar evento</Link>
      </DashboardWelcome>
      <section aria-label="Indicadores de eventos" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardMetric label="Eventos ativos" value={active} href="/organizador/eventos" icon={CalendarDays} tone="green" />
        <DashboardMetric label="Publicados" value={published} href="/organizador/eventos?etapa=proximos" icon={Rocket} tone="lilac" />
        <DashboardMetric label="Rascunhos" value={active - published} href="/organizador/eventos?etapa=rascunhos" icon={FilePenLine} tone="beige" />
        <DashboardMetric label="Confirmados na agenda" value={recent.filter(event => !event.ticketingMode).reduce((total, event) => total + event.stats.confirmedPeople, 0)} href="/organizador/eventos?etapa=proximos" icon={UsersRound} tone="blue" />
      </section>

      <section className="space-y-4" aria-labelledby="agenda-heading">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="agenda-heading" className="font-heading text-2xl font-semibold">Próximos eventos</h2><p className="mt-1 text-sm text-app-ink-muted">Publicados, na ordem em que vão acontecer.</p></div><Link href="/organizador/eventos?etapa=proximos" className={buttonVariants({ variant: "outline" })}>Ver agenda</Link></div>
        {recent.length ? <OrganizerEventList events={recent} compact /> : <EmptyState icon={<CalendarDays />} title="Sua agenda está livre" description={drafts.length ? "Continue um rascunho para preparar o próximo evento." : "Crie um evento e escolha a data para começar."} action={<Link href={drafts.length ? "/organizador/eventos?etapa=rascunhos" : "/organizador/eventos/novo"} className={buttonVariants({ variant: "outline" })}>{drafts.length ? "Continuar rascunho" : "Criar evento"}</Link>} />}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <AppSurface className="p-5 sm:p-6" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between gap-3"><h2 id="recent-heading" className="font-heading text-xl font-semibold">Confirmações recentes</h2><Link href="/organizador/notificacoes" className="text-sm font-semibold text-app-brand-ink underline">Atualizações</Link></div>
          {confirmations.length ? <ul className="mt-3 divide-y divide-app-line">{confirmations.map(entry => <li key={String(entry._id)}><Link href={`/organizador/eventos/${entry.eventId}/confirmacoes`} className="flex items-center gap-3 py-3"><CircleCheck aria-hidden="true" className="size-5 shrink-0 text-app-success-ink" /><span className="min-w-0"><strong className="block break-words text-sm">{entry.guestName}</strong><span className="block break-words text-sm text-app-ink-muted">{entry.eventName}</span></span></Link></li>)}</ul> : <p className="mt-3 text-sm leading-6 text-app-ink-muted">Quando alguém responder a um convite, a confirmação aparecerá aqui.</p>}
        </AppSurface>
        <AppSurface className="space-y-4 p-5 sm:p-6" aria-labelledby="account-summary-heading">
          <h2 id="account-summary-heading" className="font-heading text-xl font-semibold">Sua organização</h2>
          <dl className="grid grid-cols-2 gap-4"><div><dt className="text-sm text-app-ink-muted">Eventos ativos</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{active}</dd></div><div><dt className="text-sm text-app-ink-muted">Rascunhos</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{active - published}</dd></div></dl>
          {(monthlyActive || hasCredits) && <div className="space-y-2 border-t border-app-line pt-4">
            <p className="flex items-center gap-2 font-medium">{monthlyActive ? <PlanArtwork name={billing.subscription?.planName ?? ""} size={28} /> : <CreditCoins size={23} />}{monthlyActive && billing.subscription ? billing.subscription.planName : "Créditos avulsos"}</p>
            {monthlyActive && <p className="text-sm text-app-ink-muted">{limit === null ? `${used} eventos ativos · sem limite no plano` : `${used} de ${limit} eventos ativos no plano`}</p>}
            {hasCredits && <p className="text-sm"><CreditOdometer value={billing.availableCredits} /> créditos {monthlyActive ? "preservados enquanto o plano está ativo" : "disponíveis"}.</p>}
          </div>}
          <div className="flex flex-wrap gap-2"><Link href="/organizador/assinatura" className={buttonVariants({ variant: "outline" })}>Assinatura e créditos</Link><Link href="/organizador/eventos?etapa=anteriores" className={buttonVariants({ variant: "ghost" })}>Eventos anteriores</Link></div>
        </AppSurface>
      </div>
      {drafts.length > 0 && <AppSurface className="space-y-3 p-5 sm:p-6" aria-labelledby="drafts-heading">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="drafts-heading" className="font-heading text-xl font-semibold">Continue seus rascunhos</h2><Link href="/organizador/eventos?etapa=rascunhos" className="text-sm font-semibold text-app-brand-ink underline">Ver rascunhos</Link></div>
        <p className="text-sm text-app-ink-muted">Prepare os detalhes e revise antes de publicar. Seus rascunhos ainda não recebem convidados.</p>
        <ul className="divide-y divide-app-line">
          {drafts.map(event => <li key={String(event._id)}><Link href={`/organizador/eventos/${event._id}`} className="flex min-h-14 items-center gap-3 py-2 font-medium">
            <FilePenLine aria-hidden="true" className="size-5 shrink-0 text-app-warning-ink" /><span className="min-w-0 flex-1 break-words">{event.eventName}</span><ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </Link></li>)}
        </ul>
      </AppSurface>}

    </AppPage>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando eventos do organizador" />}><OrganizerOverview /></Suspense>;
}
