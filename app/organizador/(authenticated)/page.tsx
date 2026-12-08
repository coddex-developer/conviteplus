import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { ArrowRight, CalendarDays, CircleCheck, FilePenLine, Plus, Ticket } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
import { listOrganizerEvents } from "@/lib/organizer-events";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";

async function OrganizerOverview() {
  const scope = await requireOrganizerPage();
  const match = { organizationId: scope.organizationId, archivedAt: null };
  const [active, published, recent, drafts, billing, confirmations] = await Promise.all([
    EventDB.countDocuments(match),
    EventDB.countDocuments({ ...match, published: { $ne: false } }),
    listOrganizerEvents(scope, { archived: false }),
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
  ]);
  const { used, limit } = billing.monthlyUsage;
  const monthlyActive = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  const hasCredits = billing.availableCredits > 0;
  const progress = limit !== null && limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="space-y-6">
      <section className="cp-enter relative isolate overflow-hidden rounded-[2rem] bg-app-brand-soft p-6 shadow-app-xs sm:p-8 lg:min-h-64 lg:p-10">
        <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[44%] lg:block">
          <div className="absolute top-12 right-16 size-44 rounded-full border-[18px] border-app-brand/10" />
          <div className="absolute right-24 bottom-8 h-36 w-28 rotate-6 rounded-[1.75rem] border border-app-brand/15 bg-white/80 shadow-app-lg">
            <div className="mx-auto mt-6 h-2 w-10 rounded-full bg-app-brand/20" />
            <div className="mx-auto mt-5 grid size-14 place-items-center rounded-full bg-app-accent-soft">
              <CircleCheck className="size-7 text-app-accent-ink" />
            </div>
            <div className="mx-auto mt-4 h-2 w-16 rounded-full bg-app-brand/15" />
          </div>
          <span className="absolute top-16 right-10 size-4 rotate-12 rounded-sm bg-app-accent" />
          <span className="absolute right-52 bottom-12 size-3 rounded-full bg-app-warning" />
        </div>
        <div className="relative max-w-xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-app-brand-ink">
            <CalendarDays size={14} aria-hidden="true" /> Central do organizador
          </p>
          <h1 className="max-w-lg font-heading text-4xl font-semibold leading-[1.02] tracking-tight text-app-brand-ink sm:text-5xl">
            Momentos incríveis começam aqui.
          </h1>
          <p className="mt-4 max-w-md text-base leading-7 text-app-brand-ink/75">
            Transforme a ocasião em um convite bonito e acompanhe cada resposta.
          </p>
          <Link href="/organizador/eventos/novo" className={buttonVariants({ className: "mt-7 min-h-12 px-5 shadow-app-md" })}>
            <Plus aria-hidden="true" /> Criar evento
          </Link>
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {[
          { title: "Eventos ativos", value: active, icon: CalendarDays, tone: "bg-app-success-soft text-app-success-ink" },
          { title: "Publicados", value: published, icon: CircleCheck, tone: "bg-app-accent-soft text-app-accent-ink" },
          { title: "Rascunhos", value: active - published, icon: FilePenLine, tone: "bg-app-warning-soft text-app-warning-ink", wide: "col-span-2 lg:col-span-1" },
        ].map(({ title, value, icon: Icon, tone, wide }, index) => (
          <div key={title} className={`cp-enter cp-enter-delay-${index + 1} cp-interactive relative overflow-hidden rounded-[1.25rem] p-5 ${tone} ${wide ?? ""}`}>
            <dt className="flex items-center justify-between gap-3 text-sm font-medium">
              {title}<span className="grid size-9 place-items-center rounded-full bg-white/65"><Icon size={17} aria-hidden="true" /></span>
            </dt>
            <dd className="mt-5 font-heading text-4xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,0.55fr)]">
        <section className="rounded-[1.5rem] border border-app-line bg-app-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Agenda</p><h2 className="mt-1 font-heading text-xl font-semibold">Próximos eventos</h2></div>
            <Link href="/organizador/eventos" className="text-sm font-semibold text-app-brand-ink">Ver todos</Link>
          </div>
          {recent.events.length ? <OrganizerEventList events={recent.events.slice(0, 4)} /> : <p className="rounded-[1.25rem] border border-dashed border-app-line p-8 text-center text-sm text-app-ink-muted">Crie seu primeiro evento para começar.</p>}
        </section>

        <div className="grid gap-4">
          {(monthlyActive || hasCredits) && <section className="overflow-hidden rounded-[1.5rem] border border-app-brand/15 bg-app-surface">
            <div className="flex items-start justify-between gap-3 bg-app-brand-soft px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-app-brand-ink">{monthlyActive ? (hasCredits ? "Assinatura e créditos" : "Assinatura") : "Créditos avulsos"}</p>
                <h2 className="mt-1 break-words font-heading text-xl font-semibold">{monthlyActive && billing.subscription ? billing.subscription.planName : "Suas publicações"}</h2>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-surface text-app-brand-ink"><Ticket aria-hidden="true" className="size-5" /></span>
            </div>
            <div className="space-y-4 p-5 sm:px-6">
              {hasCredits && <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-app-ink-muted">{monthlyActive ? "Créditos avulsos preservados" : "Créditos disponíveis"}</span>
                <strong className="font-heading text-2xl text-app-brand-ink tabular-nums"><CreditOdometer value={billing.availableCredits} /></strong>
              </div>}
              {monthlyActive && hasCredits && <p className="text-xs text-app-ink-muted">Seu plano mensal está em uso. O saldo avulso permanece guardado.</p>}
              {monthlyActive && <div className={hasCredits ? "space-y-2 border-t border-app-line pt-4" : "space-y-2"}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <p className="font-medium">Eventos ativos no plano</p>
                  {limit !== null && limit > 0 && <p className="font-semibold text-app-brand-ink tabular-nums">{used} de {limit}</p>}
                </div>
                {limit === null ? <p className="text-sm text-app-ink-muted">{used} eventos ativos · limite ilimitado.</p> : limit > 0 ? (
                  <div role="progressbar" aria-label="Limite de eventos ativos no plano" aria-valuemin={0} aria-valuemax={limit}
                    aria-valuenow={Math.min(used, limit)} aria-valuetext={`${used} de ${limit} eventos ativos`}
                    className="h-2.5 overflow-hidden rounded-full bg-app-surface-muted">
                    <div className="h-full rounded-full bg-linear-to-r from-app-brand to-app-accent" style={{ width: `${progress}%` }} />
                  </div>
                ) : <p className="text-sm text-app-ink-muted">{used} de {limit} eventos ativos.</p>}
              </div>}
              <Link href="/organizador/assinatura" className={buttonVariants({ variant: "outline", className: "w-full" })}>{monthlyActive ? (hasCredits ? "Gerenciar assinatura e créditos" : "Gerenciar assinatura") : "Gerenciar créditos"}</Link>
            </div>
          </section>}

          <section className="rounded-[1.5rem] border border-app-line bg-app-surface p-5 sm:p-6">
            <h2 className="font-heading text-lg font-semibold">Confirmações recentes</h2>
            {confirmations.length ? <ul className="mt-3 divide-y divide-app-line">
              {confirmations.slice(0, 4).map((entry) => <li key={String(entry._id)}>
                <Link href={`/organizador/eventos/${entry.eventId}/confirmacoes`} className="flex items-center gap-3 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-app-success-soft text-app-success-ink"><CircleCheck size={16} /></span>
                  <span className="min-w-0"><strong className="block truncate text-sm">{entry.guestName}</strong><span className="block truncate text-xs text-app-ink-muted">{entry.eventName}</span></span>
                </Link>
              </li>)}
            </ul> : <p className="mt-3 text-sm leading-6 text-app-ink-muted">As confirmações aparecerão aqui.</p>}
          </section>
        </div>
      </div>

      {drafts.length > 0 && <section className="rounded-[1.5rem] border border-app-line bg-app-surface p-5 sm:p-6">
        <h2 className="font-heading text-lg font-semibold">Continue seus rascunhos</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {drafts.map((event) => <Link key={String(event._id)} href={`/organizador/eventos/${event._id}`} className="flex min-h-16 items-center justify-between gap-3 rounded-[1.25rem] bg-app-warning-soft px-4 text-app-warning-ink">
            <span className="truncate text-sm font-semibold">{event.eventName}</span><ArrowRight className="size-4 shrink-0" />
          </Link>)}
        </div>
      </section>}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando eventos do organizador" />}><OrganizerOverview /></Suspense>;
}
