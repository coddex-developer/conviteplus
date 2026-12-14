import { BackLink } from "@/components/ui/back-link";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";

import { Suspense } from "react";
import { PaymentHistory } from "@/components/billing/payment-history";
import { CheckoutOrders } from "@/components/billing/checkout-catalog";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { searchParams: Promise<{ antes?: string | string[]; pedido?: string | string[] }> };

async function OrganizerPaymentHistory({ searchParams }: Props) {
  const [{ organizationId }, { antes, pedido }] = await Promise.all([requireOrganizerPage(), searchParams]);
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const orderId = typeof pedido === "string" && /^[a-f0-9]{24}$/i.test(pedido) ? pedido : undefined;
  return <div className="space-y-6">{orderId && <CheckoutOrders organizationId={organizationId} orderId={orderId} />}<AppSurface as="section" className="space-y-4 p-5 sm:p-6"><div><h2 className="font-heading text-lg font-semibold">Histórico de compras</h2><p className="text-sm text-app-ink-muted">Veja a situação de cada pagamento.</p></div><PaymentHistory href="/organizador/assinatura/pagamentos" organizationId={organizationId} before={before} /></AppSurface></div>;
}

export default function Page({ searchParams }: Props) {
  return (
    <AppPage as="section" className="space-y-4">
      <BackLink href="/organizador/assinatura">Voltar à assinatura</BackLink>
      <PageHeader title="Minhas compras" description="Acompanhe pagamentos de planos, créditos e renovações. Vendas de ingressos são acompanhadas separadamente." />
      <Suspense fallback={<PageSpinner mode="section" label="Carregando pagamentos" />}>
        <OrganizerPaymentHistory searchParams={searchParams} />
      </Suspense>
    </AppPage>
  );
}
