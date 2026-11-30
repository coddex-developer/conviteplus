import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/organizer/print-button";
import { organizerGuestPage } from "@/lib/organizer-attendance";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { getBillingEntitlements, isEventPublicationActive } from "@/lib/billing";
import { getOrganizerEvent } from "@/lib/organizer-events";
import { PageHeader } from "@/components/ui/page-header";

const labels = { pending: "Pendente", confirmed: "Vou", maybe: "Talvez", declined: "Não vou" };

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string }>;
}) {
  const [scope, { id }, query] = await Promise.all([requireOrganizerPage(), params, searchParams]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const event = await getOrganizerEvent(scope, id);
  if (!event) notFound();
  const entitlements = await getBillingEntitlements(scope.organizationId, event._id);
  const paid = ["active", "cancellation_scheduled"].includes(entitlements.subscriptionStatus)
    || Boolean(event.billingGrant && await isEventPublicationActive(event));
  if (!paid) notFound();
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const data = await organizerGuestPage(scope, id, before);
  if (!data) notFound();
  const base = `/organizador/eventos/${id}`;

  return (
    <section className="space-y-5 print:text-black">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`${base}/convidados`} className="text-sm underline underline-offset-4">Voltar à lista</Link>
        <PrintButton />
      </div>
      <PageHeader eyebrow="Impressão" title={`${data.eventName} · Lista de convidados`} />
      <table className="w-full border-collapse text-left text-sm">
        <thead><tr className="border-b"><th scope="col" className="p-2">Nome</th><th scope="col" className="p-2">Presença</th><th scope="col" className="p-2">Acompanhantes</th></tr></thead>
        <tbody>
          {data.guests.map((guest) => <tr className="border-b" key={guest.id}><td className="p-2">{guest.name}</td><td className="p-2">{labels[guest.status]}</td><td className="p-2">{guest.companionCount}</td></tr>)}
          {data.legacy.map((name, index) => <tr className="border-b" key={`legacy-${index}`}><td className="p-2">{name}</td><td className="p-2">Vou</td><td className="p-2">0</td></tr>)}
        </tbody>
      </table>
      {data.nextCursor && <Link className="text-sm underline underline-offset-4 print:hidden" href={`${base}/imprimir?antes=${data.nextCursor}`}>Próxima página para impressão</Link>}
    </section>
  );
}
