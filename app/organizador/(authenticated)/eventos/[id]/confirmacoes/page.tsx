import { notFound } from "next/navigation";
import { OrganizerRequestControls } from "@/components/organizer/organizer-request-controls";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/date-format";
import { organizerConfirmations } from "@/lib/organizer-attendance";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { AppPage } from "@/components/ui/app-surfaces";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [scope, { id }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const data = await organizerConfirmations(scope, id);
  if (!data) notFound();

  return (
    <AppPage as="section" className="space-y-6">
      <PageHeader eyebrow="Participação" title="Pedidos de participação" description="Analise as solicitações para entrar na lista do evento." />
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
