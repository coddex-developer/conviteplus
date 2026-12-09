import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizerRequestControls } from "@/components/organizer/organizer-request-controls";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/date-format";
import { organizerConfirmations } from "@/lib/organizer-attendance";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { AppPage } from "@/components/ui/app-surfaces";

const labels = { confirmed: "Vou", maybe: "Talvez", declined: "Não vou", pending: "Pendente" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [scope, { id }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const data = await organizerConfirmations(scope, id);
  if (!data) notFound();

  return (
    <AppPage as="section" className="space-y-6">
      <Link className="text-sm underline underline-offset-4" href={`/organizador/eventos/${id}`}>Voltar ao evento</Link>
      <PageHeader eyebrow="Respostas" title="Confirmações" description={data.eventName} />
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((status) => (
          <div key={status} className="rounded-app-lg border border-app-line bg-app-surface p-4">
            <dt className="text-sm text-app-ink-muted"><Link href={`/organizador/eventos/${id}/convidados?estado=${status}`} className="text-app-brand-ink underline">{labels[status]}</Link></dt><dd className="mt-1 font-heading text-2xl font-semibold">{data.totals[status]}</dd>
          </div>
        ))}
      </dl>
      <h2 className="font-heading text-xl font-semibold">Pedidos de participação</h2>
      <p className="text-sm text-app-ink-muted">Aprovar um pedido inclui a pessoa na lista para que ela confirme a presença. Os limites do evento continuam sendo verificados.</p>
      {data.requests.length === 0 ? <EmptyState title="Nenhum pedido pendente" description="Os novos pedidos aparecerão aqui quando alguém solicitar participação." /> : (
        <ul className="divide-y divide-app-line rounded-app-lg border border-app-line bg-app-surface">
          {data.requests.map((request) => (
            <li key={request.id} className="flex flex-wrap justify-between gap-3 p-4">
              <div><p className="font-medium">{request.name || "Convidado"}</p><p className="text-sm text-app-ink-muted">{formatDateTime(request.date)}</p></div>
              {!data.archived && <OrganizerRequestControls eventId={id} requestId={request.id} />}
            </li>
          ))}
        </ul>
      )}
    </AppPage>
  );
}
