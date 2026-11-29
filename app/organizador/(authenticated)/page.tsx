import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, CircleCheck, FilePenLine, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
import { listOrganizerEvents } from "@/lib/organizer-events";
import { requireOrganizerPage } from "@/lib/organizer-page";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import RSVPDB from "@/models/RSVPDB";

async function OrganizerOverview() {
  const scope = await requireOrganizerPage();
  const match = { organizationId: scope.organizationId, archivedAt: null };
  const [active, published, recent, drafts, subscription, confirmations] = await Promise.all([
    EventDB.countDocuments(match),
    EventDB.countDocuments({ ...match, published: { $ne: false } }),
    listOrganizerEvents(scope, { archived: false }),
    EventDB.find({ ...match, published: false }).select("eventName").sort({ updatedAt: -1 }).limit(3).lean(),
    SubscriptionDB.findOne({ organizationId: scope.organizationId, expiresAt: { $gt: new Date() }, revokedAt: null }).select("planName maxActiveEvents").lean(),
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
  const indicators = [
    { title: "Eventos ativos", value: active, icon: CalendarDays },
    { title: "Publicados", value: published, icon: CircleCheck },
    { title: "Rascunhos", value: active - published, icon: FilePenLine },
  ];

  return (
    <div className="space-y-8">
      <section className="cp-enter relative isolate overflow-hidden rounded-[2rem] border border-app-line bg-app-surface p-6 shadow-app-sm sm:p-8 lg:p-10">
        <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[42%] bg-[radial-gradient(circle_at_70%_35%,var(--app-brand-soft)_0,transparent_48%),radial-gradient(circle_at_82%_78%,var(--app-accent-soft)_0,transparent_38%)] lg:block" />
        <div className="relative max-w-2xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-app-brand-soft px-3 py-1 text-xs font-semibold text-app-brand-ink">
            <CalendarDays size={14} aria-hidden="true" /> Central do organizador
          </p>
          <h1 className="max-w-xl font-heading text-4xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">Seu próximo evento começa aqui</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-app-ink-muted">Crie um convite com a cara da ocasião, acompanhe respostas e mantenha tudo em movimento.</p>
        </div>
        <div className="relative mt-7">
          <Link href="/organizador/eventos/novo" className={buttonVariants({ className: "min-h-12 px-5 shadow-app-md" })}>
            <Plus aria-hidden="true" /> Criar novo convite
          </Link>
        </div>
      </section>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {indicators.map(({ title, value, icon: Icon }, index) => (
          <div key={title} className={`cp-enter cp-enter-delay-${Math.min(index + 1, 3)} cp-interactive rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs sm:p-5`}>
            <dt className="flex items-center gap-2 text-sm font-medium text-app-ink-muted"><Icon size={16} aria-hidden="true" />{title}</dt>
            <dd className="mt-3 font-heading text-3xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {drafts.length > 0 && <section className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Continue seus convites</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {drafts.map((event) => <li key={String(event._id)}>
            <Link href={`/organizador/eventos/${event._id}`} className="flex min-h-20 items-center justify-between gap-3 rounded-app-xl border border-app-line bg-app-surface p-4 hover:border-app-brand">
              <span className="min-w-0"><strong className="block truncate">{event.eventName}</strong><span className="text-xs text-app-ink-muted">Continuar rascunho</span></span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>)}
        </ul>
      </section>}
      {subscription && <section className="rounded-app-xl border border-app-line bg-app-surface p-5">
        <Link className="font-semibold underline underline-offset-4" href="/organizador/assinatura">{subscription.planName}</Link>
        <p className="mt-1 text-sm text-app-ink-muted">{active} de {subscription.maxActiveEvents} eventos ativos utilizados</p>
      </section>}
      <section className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Confirmações recentes</h2>
        {confirmations.length ? <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
          {confirmations.map((entry) => <li key={String(entry._id)}>
            <Link href={`/organizador/eventos/${entry.eventId}/confirmacoes`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-app-surface-muted">
              <span className="min-w-0"><strong className="block break-words">{entry.guestName}</strong><span className="block truncate text-app-ink-muted">{entry.eventName}</span></span>
              <CircleCheck className="size-5 shrink-0 text-app-success" aria-hidden="true" />
            </Link>
          </li>)}
        </ul> : <p className="text-sm text-app-ink-muted">As confirmações dos seus convidados vão aparecer aqui.</p>}
      </section>
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-semibold">Eventos recentes</h2>
          <Link href="/organizador/eventos" className="text-sm font-medium text-app-brand-ink underline underline-offset-4">Ver todos</Link>
        </div>
        <OrganizerEventList events={recent.events.slice(0, 5)} />
      </section>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<p role="status">Carregando seus eventos…</p>}><OrganizerOverview /></Suspense>;
}
