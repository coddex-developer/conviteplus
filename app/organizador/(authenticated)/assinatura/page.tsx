
import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { CheckoutCatalog, CheckoutOrders } from "@/components/billing/checkout-catalog";
import { buttonVariants } from "@/components/ui/button";
import { formatBrl, subscriptionStatus } from "@/lib/billing-display";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import SubscriptionDB from "@/models/SubscriptionDB";
import { PageHeader } from "@/components/ui/page-header";
import { SubscriptionManagementDialog } from "@/components/billing/subscription-management-dialog";

type Props = { searchParams: Promise<{ pedido?: string | string[] }> };

async function Billing({ searchParams }: Props) {
  const { organizationId } = await requireOrganizerPage();
  const { pedido } = await searchParams;
  const orderId = typeof pedido === "string" && /^[a-f0-9]{24}$/i.test(pedido) ? pedido : undefined;
  const [row, billing] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    getOrganizerBillingSummary(String(organizationId)),
  ]);
  const activeCredits = billing.availableCredits;
  return (
    <section className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        title="Planos e pagamentos"
        description="Escolha a modalidade de publicação que faz sentido para seus eventos."
        actions={<Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "outline" })}>Histórico de pagamentos</Link>}
      />
      {orderId && <CheckoutOrders organizationId={organizationId} orderId={orderId} />}
      <CheckoutCatalog />
      {(row || activeCredits > 0) && (
        <section aria-labelledby="my-plan" className="space-y-3">
          <h2 id="my-plan" className="font-heading text-xl font-semibold">Sua contratação</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {row && (
              <article className="premium-surface space-y-2 p-5">
                <h3 className="font-heading text-lg font-semibold">{row.planName}</h3>
                <p className="text-sm">{subscriptionStatus(row)} · {formatBrl(row.priceCents)}</p>
                <p className="text-sm text-app-ink-muted">Vencimento em {formatDateTimeInTimeZone(row.expiresAt)}</p>
                {!row.revokedAt && row.status !== "expired" && row.status !== "cancelled" &&
                  row.status !== "past_due" && !row.cancellationScheduledAt && (
                  <SubscriptionManagementDialog planName={row.planName} coverageUntil={row.expiresAt} />
                )}
              </article>
            )}
            {activeCredits > 0 && (
              <article className="premium-surface space-y-2 p-5">
                <h3 className="font-heading text-lg font-semibold">Créditos de publicação</h3>
                <p className="text-sm text-app-ink-muted">
                  <CreditOdometer value={activeCredits} /> {activeCredits === 1 ? "crédito disponível" : "créditos disponíveis"}
                </p>
              </article>
            )}
          </div>
        </section>
      )}
      {!orderId && <CheckoutOrders organizationId={organizationId} />}
      <div>
        <Link href="/organizador/ajuda" className={buttonVariants({ variant: "ghost" })}>Ajuda com planos e pagamentos</Link>
      </div>
    </section>
  );
}

export default function Page({ searchParams }: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando oferta e pagamentos" />}><Billing searchParams={searchParams} /></Suspense>;
}
