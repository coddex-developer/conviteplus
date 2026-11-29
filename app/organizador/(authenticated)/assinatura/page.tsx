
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
import { SubscriptionManagementDialog } from "@/components/billing/subscription-management-dialog";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";

type Props = { searchParams: Promise<{ pedido?: string | string[] }> };

async function Billing({ searchParams }: Props) {
  const { organizationId } = await requireOrganizerPage();
  const { pedido } = await searchParams;
  const orderId = typeof pedido === "string" && /^[a-f0-9]{24}$/i.test(pedido) ? pedido : undefined;
  const [row, used, charges, creditUsage] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    EventDB.countDocuments({ organizationId, archivedAt: null, published: true }),
    CheckoutChargeDB.find({
      organizationId,
      mode: mercadoPagoActiveMode(),
      status: "approved",
      validUntil: { $gt: new Date() },
    }).lean(),
    EventPublicationDB.aggregate<{ _id: unknown; count: number }>([
      { $match: { organizationId, kind: "package" } },
      { $group: { _id: "$chargeId", count: { $sum: 1 } } },
    ]),
  ]);
  const usageByCharge = new Map(creditUsage.map((row) => [String(row._id), row.count]));
  const activeCredits = charges
    .filter((charge) => charge.packageCreditGrant > 0)
    .reduce((total, charge) =>
      total + Math.max(0, charge.packageCreditGrant - (usageByCharge.get(String(charge._id)) ?? 0)),
    0);
  return <section className="space-y-5">
    <PageHeader eyebrow="Cobrança" title="Planos e pagamentos" description="Acompanhe seu plano, créditos, utilização e opções de contratação." />
    <article className="space-y-2 rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
      <h2 className="font-heading text-xl font-semibold">{row?.planName ?? "Sem assinatura vinculada"}</h2>
      {row && <>
        <p>{subscriptionStatus(row)} · {formatBrl(row.priceCents)}</p>
        <p className="text-sm text-app-ink-muted">Vencimento em {formatDateTimeInTimeZone(row.expiresAt)}</p>
        <p className="text-sm">Eventos ativos <strong>{used} de {row.maxActiveEvents}</strong></p>
        {!row.revokedAt &&
          row.status !== "expired" &&
          row.status !== "cancelled" &&
          row.status !== "past_due" &&
          !row.cancellationScheduledAt && (
          <SubscriptionManagementDialog planName={row.planName} coverageUntil={row.expiresAt} />
        )}
      </>}
    </article>
    <article className="rounded-[1.75rem] border border-app-accent/20 bg-app-accent-soft p-5">
      <p className="text-xs font-semibold tracking-[0.14em] text-app-accent-ink uppercase">Créditos avulsos</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-heading text-3xl font-semibold text-app-accent-ink">{activeCredits}</p>
          <p className="mt-1 text-sm text-app-accent-ink">crédito(s) disponível(is)</p>
        </div>
        <Link href="#ofertas" className={buttonVariants({ variant: "outline" })}>Comprar créditos</Link>
      </div>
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
