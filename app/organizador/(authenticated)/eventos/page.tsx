import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
import { listOrganizerEvents } from "@/lib/organizer-events";
import { requireOrganizerPage } from "@/lib/organizer-page";

export default async function Page({ searchParams }: {
  searchParams: Promise<{ arquivados?: string; antes?: string }>;
}) {
  const [scope, query] = await Promise.all([requireOrganizerPage(), searchParams]);
  const archived = query.arquivados === "1";
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const { events, nextCursor } = await listOrganizerEvents(scope, { archived, before });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-heading text-3xl font-semibold">Meus eventos</h1>
        <Link href="/organizador/eventos/novo" className={buttonVariants({ className: "min-h-11" })}>
          <Plus aria-hidden="true" /> Novo evento
        </Link>
      </div>
      <nav aria-label="Estado dos eventos" className="flex flex-wrap gap-2">
        <Link href="/organizador/eventos" aria-current={!archived ? "page" : undefined}
          className={buttonVariants({ variant: archived ? "ghost" : "secondary", className: "min-h-11" })}>Ativos</Link>
        <Link href="/organizador/eventos?arquivados=1" aria-current={archived ? "page" : undefined}
          className={buttonVariants({ variant: archived ? "secondary" : "ghost", className: "min-h-11" })}>Arquivados</Link>
      </nav>
      <OrganizerEventList events={events} />
      {nextCursor && <Link href={`/organizador/eventos?${archived ? "arquivados=1&" : ""}antes=${nextCursor}`}
        className={buttonVariants({ variant: "outline" })}>Próxima página</Link>}
      {before && <Link href={archived ? "/organizador/eventos?arquivados=1" : "/organizador/eventos"}
        className="ml-4 text-sm underline underline-offset-4">Voltar à primeira página</Link>}
    </section>
  );
}
