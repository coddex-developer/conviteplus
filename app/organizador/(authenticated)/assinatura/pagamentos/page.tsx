import { AppPage, AppSurface } from "@/components/ui/app-surfaces";

import Link from "next/link";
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
  return <div className="space-y-6">{orderId && <CheckoutOrders organizationId={organizationId} orderId={orderId} />}<AppSurface as="section" className="space-y-4 p-5 sm:p-6"><div><h2 className="font-heading text-lg font-semibold">Histórico de compras</h2><p className="text-sm text-app-ink-muted">Acompanhe os pagamentos feitos ao ConvitePlus por créditos, planos e renovações.</p></div><PaymentHistory href="/organizador/assinatura/pagamentos" organizationId={organizationId} before={before} /></AppSurface></div>;
}

export default function Page({ searchParams }: Props) {
  return (
    <AppPage as="section" className="space-y-4">
      <Link href="/organizador/assinatura" className="text-sm underline underline-offset-4">Voltar aos benefícios</Link>
      <PageHeader eyebrow="Planos e créditos" title="Minhas compras" description="Seus pagamentos ao ConvitePlus por planos, créditos e renovações. As vendas de ingressos são acompanhadas separadamente. Uma tentativa de checkout não representa uma compra confirmada." />
      <Suspense fallback={<PageSpinner mode="section" label="Carregando pagamentos" />}>
        <OrganizerPaymentHistory searchParams={searchParams} />
      </Suspense>
    </AppPage>
  );
}
