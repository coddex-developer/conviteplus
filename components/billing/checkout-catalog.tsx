import { AppSurface } from "@/components/ui/app-surfaces";
import { PlanDescription } from "@/components/billing/plan-description";
import { ControlButton } from "@/components/ui/controls";
import { requestTimeMs } from "@/lib/server-request-time";
import { BillingComingSoon } from "@/components/billing/billing-coming-soon";
import Link from "next/link";
import { Check } from "lucide-react";
import { PremiumCrown } from "@/components/ui/premium-crown";
import { CreditCoins } from "@/components/ui/credit-coins";
import type { Types } from "mongoose";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { PlanTypeTabs } from "@/components/billing/plan-type-tabs";
import { Badge } from "@/components/ui/badge";
import { getBillingCatalog } from "@/lib/billing/catalog-service";
import { formatBrl } from "@/lib/billing-display";
import { offerBenefits } from "@/lib/billing/offer-benefits";
import { checkoutPath } from "@/lib/checkout-return-path";
import { mercadoPagoActiveMode, mercadoPagoCheckoutUrl } from "@/lib/mercado-pago";
import { checkoutUnavailableMessage, getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";


const paymentLabels: Record<string, string> = {
  approved: "Pagamento aprovado", pending: "Aguardando confirmação", in_process: "Em análise",
  rejected: "Pagamento recusado", cancelled: "Cancelado", refunded: "Estornado",
  charged_back: "Contestação registrada", in_mediation: "Em disputa",
};

type Offer = Awaited<ReturnType<typeof getBillingCatalog>>["monthly"][number];

function PlanOptions({ offers, monthly, available, testMode, selectedPlan }: {
  offers: Offer[];
  monthly: boolean;
  available: boolean;
  testMode: boolean;
  selectedPlan?: string;
}) {
  if (!offers.length) return null;

  return (
    <div className="space-y-3">
      {!available && <p className="rounded-app-xl border border-app-line bg-app-surface px-4 py-3 text-sm text-app-ink-muted">{checkoutUnavailableMessage}</p>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {[...offers].sort((a,b)=>Number(String(b._id)===selectedPlan)-Number(String(a._id)===selectedPlan)).map((plan) => {
          const features = offerBenefits(plan, monthly);

          return (
            <AppSurface as="article" key={String(plan._id)} className={`group flex min-w-0 flex-col overflow-hidden rounded-[1.5rem] border transition hover:shadow-app-md ${monthly ? "cp-plan-gold cp-plan-card" : "cp-plan-violet cp-plan-card"} ${available ? "" : "opacity-60"} ${String(plan._id)===selectedPlan?"ring-2 ring-app-brand":""}`}>
              <div className={`relative isolate flex min-h-40 items-center justify-between gap-3 overflow-hidden px-5 py-5 sm:px-6 cp-plan-banner`}>
                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full opacity-20" viewBox="0 0 480 180" preserveAspectRatio="none"><path d="M0 150 C130 70 320 220 480 40 V180 H0Z" fill="currentColor"/><path d="M220 0 C330 90 400 20 480 100 V0Z" fill="currentColor" opacity=".4"/></svg>
                <div className="min-w-0 space-y-2">
                  <p className="inline-flex rounded-full bg-white/60 px-3 py-1 text-xs font-semibold dark:bg-black/20">{monthly ? "Plano mensal" : "Créditos"}</p>
                  {String(plan._id)===selectedPlan&&<Badge tone="success">Plano escolhido</Badge>}
                  <h3 className="break-words font-heading text-2xl font-bold leading-tight">{plan.name}</h3>
                  <PlanDescription description={plan.description} rich={plan.descriptionRich} />
                </div>
                {monthly ? <PremiumCrown size={88} className="shrink-0" /> : <CreditCoins size={88} className="shrink-0" />}
              </div>
              <div className="flex-1 space-y-4 p-5 sm:p-6">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`font-heading text-3xl font-bold tabular-nums cp-plan-price`}>{formatBrl(plan.priceCents)}</span>
                  <span className="text-sm text-app-ink-muted">{monthly ? "/mês" : "pagamento único"}</span>
                </p>
                <ul className="space-y-2 border-t border-app-line pt-4 text-sm text-app-ink">
                  {[...new Set(features)].map(feature => <li key={feature} className="flex items-start gap-2.5">
                    <span className={`grid size-5 shrink-0 place-items-center rounded-full cp-plan-check`}><Check aria-hidden="true" className="size-3.5" /></span>
                    <span className="min-w-0 break-words">{feature}</span>
                  </li>)}
                </ul>
              </div>
              <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                {available ? <CheckoutButton planId={String(plan._id)} monthly={monthly} testMode={testMode} appearance={monthly ? "gold" : "violet"} /> : (
                  <ControlButton type="button" disabled className="min-h-11 w-full cursor-not-allowed rounded-full bg-app-surface text-sm font-semibold text-app-ink-muted">
                    Contratação indisponível
                  </ControlButton>
                )}
              </div>
            </AppSurface>
          );
        })}
      </div>
    </div>
  );
}

export async function CheckoutCatalog({ monthlyOnly = false, packagesOnly = false, initialType, selectedPlan }: { monthlyOnly?: boolean; packagesOnly?: boolean; initialType?: "monthly" | "package"; selectedPlan?: string } = {}) {
  const { mode, monthly, packages } = await getBillingCatalog();
  const showMonthly = !packagesOnly && monthly.length > 0;
  const showPackages = !monthlyOnly && packages.length > 0;
  if (!showMonthly && !showPackages) return <BillingComingSoon />;
  const { availability } = await getMercadoPagoCheckout(mode);
  const defaultType = initialType ?? ((monthly.length === 0 || (!availability.monthly && availability.package)) && packages.length > 0
    ? "package" : "monthly");

  return (
    <section id={showPackages && !showMonthly ? "creditos" : "ofertas"} aria-labelledby="offers-title" className="space-y-4 scroll-mt-24">
      <h2 id="offers-title" className="font-heading text-xl font-semibold text-app-ink">{!showMonthly ? "Créditos avulsos" : !showPackages ? "Assinaturas disponíveis" : "Escolha seu jeito de publicar"}</h2>
      {!showMonthly ? <PlanOptions offers={packages} monthly={false} available={availability.package} testMode={mode === "test"} selectedPlan={selectedPlan} /> : !showPackages ? <PlanOptions offers={monthly} monthly available={availability.monthly} testMode={mode === "test"} selectedPlan={selectedPlan} /> : <PlanTypeTabs
        defaultType={defaultType}
        monthly={<PlanOptions offers={monthly} monthly available={availability.monthly} testMode={mode === "test"} selectedPlan={selectedPlan} />}
        packages={<PlanOptions offers={packages} monthly={false} available={availability.package} testMode={mode === "test"} selectedPlan={selectedPlan} />}
      />}
    </section>
  );
}

export async function CheckoutOrders({ organizationId, orderId }: { organizationId: Types.ObjectId; orderId?: string }) {
  const mode = await mercadoPagoActiveMode();
  const now = await requestTimeMs();
  const orders = await CheckoutOrderDB.find({ organizationId, ...(orderId ? { _id: orderId } : { mode }) })
    .sort({ _id: -1 }).limit(orderId ? 1 : 10).lean();
  if (!orders.length && !orderId) return null;

  const charges = orders.length ? await CheckoutChargeDB.find({
    organizationId, checkoutId: { $in: orders.map((order) => order._id) },
  }).sort({ providerUpdatedAt: -1 }).lean() : [];

  return (
    <AppSurface as="section" aria-labelledby="orders-title" className="space-y-3 p-5">
      <h2 id="orders-title" className="font-heading text-lg font-semibold">{orderId ? "Acompanhe seu pedido" : "Pedidos recentes"}</h2>
      {orders.length ? (
        <ul className="divide-y divide-app-line text-sm">
          {orders.map((order) => {
            const latest = charges.find((charge) => String(charge.checkoutId) === String(order._id) &&
              (!order.packagePaidBy || charge.providerPaymentId === order.packagePaidBy));
            const expired = Boolean(order.checkoutExpiresAt && order.checkoutExpiresAt.getTime() <= now);
            const status = order.paymentState === "canceled" ? "Checkout cancelado" : order.providerSubscriptionState === "cancelled" ? "Assinatura cancelada" :
              latest ? paymentLabels[latest.status] ?? "Atualização recebida" :
                order.checkoutState === "uncertain" ? "Pedido em revisão" : expired ? "Checkout expirado" : "Aguardando confirmação";
            const resumeUrl = !expired && ["checkout_created", "awaiting_payment", "rejected"].includes(order.paymentState) && order.checkoutState === "ready" && order.checkoutUrl && !latest &&
              (!order.providerSubscriptionState || order.providerSubscriptionState === "pending")
              ? mercadoPagoCheckoutUrl(order.checkoutUrl) : null;
            return <li key={String(order._id)} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>{order.planName} · {formatBrl(order.amountCents)}</span>
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={latest?.status === "approved" ? "success" : "neutral"}>{status}</Badge>
                <Link href={checkoutPath(String(order._id))} className="font-medium text-app-brand-ink underline underline-offset-4">Acompanhar compra</Link>
                {resumeUrl && <a href={resumeUrl} className="font-medium text-app-brand-ink underline underline-offset-4">Retomar pagamento</a>}
              </div>
            </li>;
          })}
        </ul>
      ) : <p className="text-sm text-app-ink-muted">Pedido não encontrado.</p>}
      {orderId && (
        <Link href="/organizador/assinatura/ofertas" className="text-sm font-medium text-app-brand-ink underline underline-offset-4">
          Voltar para as ofertas
        </Link>
      )}
    </AppSurface>
  );
}
