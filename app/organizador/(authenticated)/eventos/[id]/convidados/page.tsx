import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizerGuests } from "@/components/organizer/organizer-guests";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { featureEnabled } from "@/lib/feature-flags";
import { organizerGuestDirectory } from "@/features/events/server/organizer-guest-directory";
import { ControlInput, ControlSelect } from "@/components/ui/controls";
import { Button } from "@/components/ui/button";
import { AppPage } from "@/components/ui/app-surfaces";
import { ParticipantExportButton } from "@/components/organizer/participant-export-button";
import { responseLabels } from "@/features/events/domain/participant-export";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string; q?: string; estado?: string }>;
}) {
  const [scope, { id }, query] = await Promise.all([requireOrganizerPage(), params, searchParams]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const data = await organizerGuestDirectory(scope, id, query);
  if (!data) notFound();
  const invitationsEnabled = !data.archived && await featureEnabled("individualInvitations");
  const base = `/organizador/eventos/${id}`;
  const { before } = data;
  const pageHref = (cursor?: string) => { const params = new URLSearchParams(); if (data.q) params.set("q", data.q); if (data.status) params.set("estado", data.status); if (cursor) params.set("antes", cursor); return `${base}/convidados${params.size ? "?" + params.toString() : ""}`; };

  return (
    <AppPage as="section" className="space-y-5">
      <Link href={base} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
      <div className="flex flex-wrap justify-between gap-3">
        <PageHeader eyebrow="Lista de presença" title="Convidados" description={`${data.eventName} · ${data.total} ${data.q || data.status ? "encontrados" : "na lista"}`} />
        <Link href={`${base}/imprimir${before ? `?antes=${before}` : ""}`} className={buttonVariants({ variant: "outline" })}>Preparar impressão</Link>
      </div>
      <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" role="search" aria-label="Buscar convidados">
        <label className="grid gap-1.5 text-sm font-medium">Nome do convidado<ControlInput name="q" type="search" defaultValue={data.q} maxLength={100} placeholder="Buscar em toda a lista" /></label>
        <label className="grid gap-1.5 text-sm font-medium">Resposta<ControlSelect name="estado" defaultValue={data.status}><option value="">Todas</option>{Object.entries(responseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</ControlSelect></label>
        <Button type="submit">Buscar</Button>
      </form>
      <div className="flex flex-wrap items-center gap-3"><ParticipantExportButton eventId={id} status={data.status} />{(data.q || data.status) && <Link href={`${base}/convidados`} className="text-sm text-app-brand-ink underline">Limpar filtros</Link>}</div>
      <p className="text-xs text-app-ink-muted">O CSV inclui todos os convidados do estado escolhido, até 10.000 por arquivo. A busca por nome filtra somente a consulta na tela.</p>
      <OrganizerGuests eventId={id} guests={data.guests} archived={data.archived} invitationsEnabled={invitationsEnabled} questions={data.questions} />
      {data.total === 0 && <EmptyState title={data.q || data.status ? "Nenhum convidado com esses filtros" : "A lista está pronta para começar"} description={data.q || data.status ? "Limpe os filtros ou procure outro nome." : "Adicione um convidado ou compartilhe seu convite publicado para receber respostas."} />}
      {data.legacy.length > 0 && (
        <section className="rounded-app-lg border border-app-line bg-app-surface p-4">
          <h2 className="font-heading text-lg font-semibold">Convidados da lista anterior</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {data.legacy.map((name, index) => <li className="text-sm" key={index}>{name} · Vou</li>)}
          </ul>
        </section>
      )}
      <nav aria-label="Paginação dos convidados" className="flex flex-wrap gap-4">
        {before && <Link className="text-sm underline underline-offset-4" href={pageHref()}>Primeira página</Link>}
        {data.nextCursor && <Link className="text-sm underline underline-offset-4" href={pageHref(data.nextCursor)}>Próxima página</Link>}
      </nav>
    </AppPage>
  );
}
