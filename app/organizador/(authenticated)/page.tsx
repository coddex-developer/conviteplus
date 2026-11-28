import Link from "next/link";
import { CalendarDays, CircleCheck, FilePenLine, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
import { listOrganizerEvents } from "@/lib/organizer-events";
import { requireOrganizerPage } from "@/lib/organizer-page";
import EventDB from "@/models/EventDB";

export default async function Page() {
  const scope = await requireOrganizerPage();
  const match = { organizationId: scope.organizationId, archivedAt: null };
  const [active, published, recent] = await Promise.all([
    EventDB.countDocuments(match),
    EventDB.countDocuments({ ...match, published: { $ne: false } }),
    listOrganizerEvents(scope, { archived: false }),
  ]);
  const indicators = [
    { title: "Eventos ativos", value: active, icon: CalendarDays },
    { title: "Publicados", value: published, icon: CircleCheck },
    { title: "Rascunhos", value: active - published, icon: FilePenLine },
  ];

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">Visão geral</h1>
          <p className="mt-2 text-sm text-app-ink-muted">Acompanhe os eventos da sua organização.</p>
        </div>
        <Link href="/organizador/eventos/novo" className={buttonVariants({ className: "min-h-11" })}>
          <Plus aria-hidden="true" /> Novo evento
        </Link>
      </section>
      <dl className="grid gap-3 sm:grid-cols-3">
        {indicators.map(({ title, value, icon: Icon }) => (
          <div key={title} className="rounded-app-xl border border-app-line bg-app-surface p-5">
            <dt className="flex items-center gap-2 text-sm font-medium text-app-ink-muted"><Icon size={16} aria-hidden="true" />{title}</dt>
            <dd className="mt-3 font-heading text-3xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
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
