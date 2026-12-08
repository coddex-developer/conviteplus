import { AppSurface } from "@/components/ui/app-surfaces";
import { ControlButton } from "@/components/ui/controls";
import { requestTimeMs } from "@/lib/server-request-time";
import { BillingComingSoon } from "@/components/billing/billing-coming-soon";
import Link from "next/link";
import Image from "next/image";
import { Check, Crown, Ticket } from "lucide-react";
import type { Types } from "mongoose";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { PlanTypeTabs } from "@/components/billing/plan-type-tabs";
import { Badge } from "@/components/ui/badge";
import { getBillingCatalog } from "@/lib/billing/catalog-service";
import { formatBrl } from "@/lib/billing-display";
import { checkoutPath } from "@/lib/checkout-return-path";
import { mercadoPagoActiveMode, mercadoPagoCheckoutUrl } from "@/lib/mercado-pago";
import { checkoutUnavailableMessage, getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";

const monthlyPhotos = ["/invite-assets/casal.jpg", "/invite-assets/buque.jpg", "/invite-assets/festa.jpg"];
const packagePhotos = ["/invite-assets/bolo.jpg", "/invite-assets/baloes.jpg", "/invite-assets/mesa.jpg"];

const paymentLabels: Record<string, string> = {
  approved: "Pagamento aprovado", pending: "Aguardando confirmação", in_process: "Em análise",
  rejected: "Pagamento recusado", cancelled: "Cancelado", refunded: "Estornado",
  charged_back: "Contestação registrada", in_mediation: "Em disputa",
};

type Offer = Awaited<ReturnType<typeof getBillingCatalog>>["monthly"][number];

function PlanOptions({ offers, monthly, available, testMode }: {
  offers: Offer[];
  monthly: boolean;
  available: boolean;
  testMode: boolean;
}) {
  if (!offers.length) return null;

  return (
    <div className="space-y-3">
      {!available && <p className="rounded-app-xl border border-app-line bg-app-surface px-4 py-3 text-sm text-app-ink-muted">{checkoutUnavailableMessage}</p>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {offers.map((plan, index) => {
          const features = [
            monthly
              ? (plan.maxActiveEvents === null ? "Eventos ativos ilimitados" : `Até ${plan.maxActiveEvents} ${plan.maxActiveEvents === 1 ? "evento ativo" : "eventos ativos"} ao mesmo tempo`)
              : `${plan.maxActiveEvents} ${plan.maxActiveEvents === 1 ? "crédito" : "créditos"} de publicação`,
            `Até ${plan.peoplePerEvent} pessoas por evento`,
            ...(!monthly ? [
              "Créditos sem prazo de validade",
              "Publicação sem prazo financeiro de validade",
            ] : []),
          ];

          return (
            <AppSurface as="article" key={String(plan._id)} className={`group flex min-w-0 flex-col overflow-hidden transition hover:shadow-app-md ${available ? "" : "border-app-line bg-app-surface-muted/50 opacity-55 grayscale"}`}>
              <div aria-hidden="true" className={`relative flex h-32 items-center justify-between overflow-hidden px-5 sm:px-6 ${monthly ? "bg-app-brand-soft text-app-brand-ink" : "bg-app-accent-soft text-app-accent-ink"}`}>
                <div className="relative z-10 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em]">{monthly ? "ConvitePlus · Mensal" : "ConvitePlus · Avulso"}</p>
                  <p className="max-w-40 font-heading text-lg font-semibold leading-tight">{monthly ? "Celebre mais, organize melhor" : "Sua próxima celebração"}</p>
                </div>
                <div className="relative z-10 ml-2 mr-1 h-24 w-24 shrink-0 rotate-3 rounded-[1.25rem] border-2 border-app-surface bg-app-surface shadow-app-sm sm:w-28">
                  <div className="relative h-full w-full overflow-hidden rounded-[1.1rem]"><Image src={(monthly ? monthlyPhotos : packagePhotos)[index % 3]} alt="" fill sizes="112px" className="object-cover" /></div>
                  <span className="absolute -bottom-1 -left-2 grid size-9 place-items-center rounded-full bg-app-surface shadow-app-xs">{monthly ? <Crown className="size-5" strokeWidth={1.5} /> : <Ticket className="size-5" strokeWidth={1.5} />}</span>
                </div>
                <span className="absolute -bottom-12 right-8 size-44 rounded-full border-[18px] border-current/5" />
              </div>
              <div className="flex-1 space-y-4 p-5 sm:p-6">
                <div className="space-y-1">
                  <h3 className="font-heading text-xl font-semibold break-words text-app-ink">{plan.name}</h3>
                  {plan.description && <p className="text-sm leading-6 break-words text-app-ink-muted">{plan.description}</p>}
                </div>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-heading text-3xl font-semibold text-app-ink tabular-nums">{formatBrl(plan.priceCents)}</span>
                  <span className="text-sm text-app-ink-muted">{monthly ? "por mês" : "pagamento único"}</span>
                </p>
                <ul className="space-y-2 border-t border-app-line pt-4 text-sm text-app-ink-muted">
                  {features.map((feature) => <li key={feature} className="flex items-start gap-2">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-app-brand-ink" />
                    {feature}
                  </li>)}
                </ul>
              </div>
              <div className="border-t border-app-line bg-app-surface-muted/30 px-5 py-4 sm:px-6">
                {available ? <CheckoutButton planId={String(plan._id)} monthly={monthly} testMode={testMode} /> : (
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

export async function CheckoutCatalog({ monthlyOnly = false, packagesOnly = false, initialType }: { monthlyOnly?: boolean; packagesOnly?: boolean; initialType?: "monthly" | "package" } = {}) {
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
      {!showMonthly ? <PlanOptions offers={packages} monthly={false} available={availability.package} testMode={mode === "test"} /> : !showPackages ? <PlanOptions offers={monthly} monthly available={availability.monthly} testMode={mode === "test"} /> : <PlanTypeTabs
        defaultType={defaultType}
        monthly={<PlanOptions offers={monthly} monthly available={availability.monthly} testMode={mode === "test"} />}
        packages={<PlanOptions offers={packages} monthly={false} available={availability.package} testMode={mode === "test"} />}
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
