
import Link from "next/link";
import { Suspense } from "react";
import { PaymentHistory } from "@/components/billing/payment-history";
import { CheckoutCatalog, CheckoutOrders } from "@/components/billing/checkout-catalog";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { searchParams: Promise<{ antes?: string | string[]; pedido?: string | string[] }> };

async function OrganizerPaymentHistory({ searchParams }: Props) {
  const [{ organizationId }, { antes, pedido }] = await Promise.all([requireOrganizerPage(), searchParams]);
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const orderId = typeof pedido === "string" && /^[a-f0-9]{24}$/i.test(pedido) ? pedido : undefined;
  return <div className="space-y-6">{orderId && <CheckoutOrders organizationId={organizationId} orderId={orderId} />}<section className="premium-surface space-y-4 p-5 sm:p-6"><div><h2 className="font-heading text-lg font-semibold">Comprar créditos avulsos</h2><p className="text-sm text-app-ink-muted">Os créditos não expiram e permanecem disponíveis até serem usados.</p></div><CheckoutCatalog /></section><section className="premium-surface space-y-4 p-5 sm:p-6"><div><h2 className="font-heading text-lg font-semibold">Movimentações financeiras</h2><p className="text-sm text-app-ink-muted">Acompanhe o checkout, o método e o resultado de cada pagamento.</p></div><PaymentHistory href="/organizador/assinatura/pagamentos" organizationId={organizationId} before={before} /></section></div>;
}

export default function Page({ searchParams }: Props) {
  return (
    <section className="space-y-4">
      <Link href="/organizador/assinatura" className="text-sm underline underline-offset-4">Voltar à assinatura</Link>
      <PageHeader eyebrow="Cobrança" title="Pagamentos" description="Acompanhe compras, renovações e o estado de cada checkout." />
      <Suspense fallback={<PageSpinner mode="section" label="Carregando pagamentos" />}>
        <OrganizerPaymentHistory searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
