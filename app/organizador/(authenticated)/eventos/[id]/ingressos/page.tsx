import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireOrganizerPage, getOrganizerPageEvent } from "@/lib/organizer-page";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import TicketManagement from "@/components/organizer/ticket-management";
import TicketLotManagement from "@/components/organizer/ticket-lot-management";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ id: string }> };
async function Content({ params }: Props) {
  const { id } = await params;
  if (process.env.TICKETING_EXPERIMENTAL !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) notFound();
  await getOrganizerPageEvent(id);
  return <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-7">
    <Link href={`/organizador/eventos/${encodeURIComponent(id)}`} className="text-sm font-semibold text-app-brand-ink">Voltar ao evento</Link>
    <h1 className="font-heading text-2xl font-bold">Gestão de ingressos</h1>
    <p className="text-sm text-app-ink-muted">Ambiente de preparação. Nenhuma venda ou emissão ao público está liberada.</p>
    <TicketManagement eventId={id} />
    <TicketLotManagement eventId={id} />
  </main>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content {...props} /></Suspense>;
}
