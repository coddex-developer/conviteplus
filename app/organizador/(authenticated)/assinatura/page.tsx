
import Link from "next/link";
import { Suspense } from "react";
import { CheckoutCatalog } from "@/components/billing/checkout-catalog";
import { buttonVariants } from "@/components/ui/button";
import { formatBrl, subscriptionStatus } from "@/lib/billing-display";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import { PageHeader } from "@/components/ui/page-header";

type Props = { searchParams: Promise<{ pedido?: string | string[] }> };

async function Billing({ searchParams }: Props) {
  const { organizationId } = await requireOrganizerPage();
  const { pedido } = await searchParams;
  const orderId = typeof pedido === "string" && /^[a-f0-9]{24}$/i.test(pedido) ? pedido : undefined;
  const [row, used] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    EventDB.countDocuments({ organizationId, archivedAt: null }),
  ]);
  return <section className="space-y-5">
    <PageHeader eyebrow="Cobrança" title="Assinatura" description="Acompanhe seu plano, utilização e opções de pagamento." />
    <article className="space-y-2 rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
      <h2 className="font-heading text-xl font-semibold">{row?.planName ?? "Sem assinatura vinculada"}</h2>
      {row && <>
        <p>{subscriptionStatus(row)} · {formatBrl(row.priceCents)}</p>
        <p className="text-sm text-app-ink-muted">Vencimento em {formatDateTimeInTimeZone(row.expiresAt)}</p>
        <p className="text-sm">Eventos ativos <strong>{used} de {row.maxActiveEvents}</strong></p>
      </>}
    </article>
    <CheckoutCatalog organizationId={organizationId} orderId={orderId} />
    <div className="flex flex-wrap gap-2">
      <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "outline" })}>Histórico de pagamentos</Link>
      <Link href="/organizador/ajuda" className={buttonVariants({ variant: "ghost" })}>Falar sobre minha assinatura</Link>
    </div>
  </section>;
}

export default function Page({ searchParams }: Props) {
  return <Suspense fallback={<p role="status">Carregando oferta e pagamentos…</p>}><Billing searchParams={searchParams} /></Suspense>;
}
