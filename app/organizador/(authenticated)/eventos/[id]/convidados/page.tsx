import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizerGuests } from "@/components/organizer/organizer-guests";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { featureEnabled } from "@/lib/feature-flags";
import { organizerGuestPage } from "@/lib/organizer-attendance";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string }>;
}) {
  const [scope, { id }, query] = await Promise.all([requireOrganizerPage(), params, searchParams]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const data = await organizerGuestPage(scope, id, before);
  if (!data) notFound();
  const invitationsEnabled = !data.archived && await featureEnabled("individualInvitations");
  const base = `/organizador/eventos/${id}`;

  return (
    <section className="space-y-5">
      <Link href={base} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
      <div className="flex flex-wrap justify-between gap-3">
        <PageHeader eyebrow="Lista de presença" title="Convidados" description={`${data.eventName} · ${data.total} na lista`} />
        <Link href={`${base}/imprimir${before ? `?antes=${before}` : ""}`} className={buttonVariants({ variant: "outline" })}>Preparar impressão</Link>
      </div>
      <OrganizerGuests eventId={id} guests={data.guests} archived={data.archived} invitationsEnabled={invitationsEnabled} questions={data.questions} />
      {data.total === 0 && <EmptyState title="A lista está vazia" />}
      {data.legacy.length > 0 && (
        <section className="rounded-app-lg border border-app-line bg-app-surface p-4">
          <h2 className="font-heading text-lg font-semibold">Convidados da lista anterior</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {data.legacy.map((name, index) => <li className="text-sm" key={index}>{name} · Vou</li>)}
          </ul>
        </section>
      )}
      <nav aria-label="Paginação dos convidados" className="flex flex-wrap gap-4">
        {before && <Link className="text-sm underline underline-offset-4" href={`${base}/convidados`}>Primeira página</Link>}
        {data.nextCursor && <Link className="text-sm underline underline-offset-4" href={`${base}/convidados?antes=${data.nextCursor}`}>Próxima página</Link>}
      </nav>
    </section>
  );
}
