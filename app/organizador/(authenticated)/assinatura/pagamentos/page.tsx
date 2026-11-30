
import Link from "next/link";
import { Suspense } from "react";
import { PaymentHistory } from "@/components/billing/payment-history";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { searchParams: Promise<{ antes?: string | string[] }> };

async function OrganizerPaymentHistory({ searchParams }: Props) {
  const [{ organizationId }, { antes }] = await Promise.all([requireOrganizerPage(), searchParams]);
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  return <PaymentHistory href="/organizador/assinatura/pagamentos" organizationId={organizationId} before={before} />;
}

export default function Page({ searchParams }: Props) {
  return (
    <section className="space-y-4">
      <Link href="/organizador/assinatura" className="text-sm underline underline-offset-4">Voltar à assinatura</Link>
      <PageHeader eyebrow="Cobrança" title="Histórico de pagamentos" description="Consulte compras e renovações da organização." />
      <Suspense fallback={<PageSpinner mode="section" label="Carregando pagamentos" />}>
        <OrganizerPaymentHistory searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
