import Link from "next/link";
import type { Types } from "mongoose";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { formatBrl } from "@/lib/billing-display";
import { mercadoPagoActiveMode, mercadoPagoCheckoutOrigin } from "@/lib/mercado-pago";
import PlanDB from "@/models/PlanDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import EventPublicationDB from "@/models/EventPublicationDB";

const paymentLabels: Record<string, string> = {
  approved: "Pagamento aprovado", pending: "Aguardando confirmação", in_process: "Em análise",
  rejected: "Pagamento recusado", cancelled: "Cancelado", refunded: "Estornado",
  charged_back: "Contestação registrada", in_mediation: "Em disputa",
};

export async function CheckoutCatalog({ organizationId, orderId }: { organizationId: Types.ObjectId; orderId?: string }) {
  const mode = mercadoPagoActiveMode();
  const filter = { organizationId, mode };
  const now = new Date();
  const [offers, orders, settings, charges, used] = await Promise.all([
    PlanDB.find({ available: true, purchaseKind: { $in: ["package", "monthly"] }, peoplePerEvent: { $gt: 0 }, priceCents: { $gt: 0 } }).sort({ priceCents: 1 }).lean(),
    CheckoutOrderDB.find({ ...filter, ...(orderId ? { _id: orderId } : {}) }).sort({ _id: -1 }).limit(10).lean(),
    MercadoPagoSettingsDB.findOne({ mode }).select("testSeller").lean(),
    CheckoutChargeDB.find({ ...filter, $or: [{ validUntil: { $gt: now } }, { createdAt: { $gt: new Date(now.getTime() - 30 * 86400000) } },
      ...(orderId ? [{ checkoutId: orderId }] : [])] }).sort({ providerUpdatedAt: -1 }).lean(),
    EventPublicationDB.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { organizationId, kind: "package" } },
      { $group: { _id: "$chargeId", count: { $sum: 1 } } },
    ]),
  ]);
  const usage = new Map(used.map((row) => [String(row._id), row.count]));
  const active = charges.filter((charge) => charge.status === "approved" && charge.validUntil && charge.validUntil > now);
  const credits = active.reduce((total, charge) => total + Math.max(0, charge.packageCreditGrant - (usage.get(String(charge._id)) ?? 0)), 0);
  const monthlyLimit = Math.max(0, ...active.map((charge) => charge.monthlyEventLimit));
  if (!offers.length && !orders.length) return null;
  const configured = Boolean(settings && mercadoPagoCheckoutOrigin());
  return <section id="ofertas" className="space-y-4 rounded-[1.75rem] border border-app-line bg-app-surface p-5 scroll-mt-24">
    <h2 className="font-heading text-xl font-semibold">Mercado Pago {mode === "test" ? "em teste" : ""}</h2>
    <p className="text-sm text-app-ink-muted">Créditos disponíveis: {credits} · Limite mensal: {monthlyLimit} eventos ativos</p>
    {orders.length > 0 && <ul className="grid gap-2 text-sm">
      {orders.map((order) => {
        const latest = charges.find((charge) => String(charge.checkoutId) === String(order._id));
        return <li key={String(order._id)} className="flex flex-wrap justify-between gap-3 rounded-app-lg border border-app-line p-3">
          <span>{order.planName} · {formatBrl(order.amountCents)}</span>
          <strong>{order.providerSubscriptionState === "cancelled" ? "Assinatura cancelada" :
            latest ? paymentLabels[latest.status] ?? "Atualização recebida" : order.checkoutState === "uncertain" ? "Checkout precisa de revisão" : "Aguardando confirmação"}</strong>
          {order.checkoutState === "ready" && order.checkoutUrl && !latest &&
            (!order.providerSubscriptionState || order.providerSubscriptionState === "pending") &&
            <a href={order.checkoutUrl} className="text-sm underline underline-offset-4">Retomar checkout</a>}
        </li>;
      })}
    </ul>}
    {orderId && <Link href="/organizador/assinatura" className="text-sm underline underline-offset-4">Ver todas as ofertas e pedidos</Link>}
    {orderId && <p className="text-sm text-app-ink-muted">O status é atualizado após a confirmação do Mercado Pago. Recarregue a página para consultar novamente.</p>}
    {!orderId && <>
      {!configured && <p className="text-sm text-app-ink-muted">{mode === "test" ? "A administração ainda precisa configurar o ambiente de teste." : "A administração ainda precisa configurar o Mercado Pago em produção."}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {offers.map((plan) => <article className="space-y-3 rounded-app-lg border border-app-line p-4" key={String(plan._id)}>
          <h3 className="font-semibold">{plan.name}</h3>
          {plan.description && <p className="text-sm">{plan.description}</p>}
          <p className="text-lg font-semibold">{formatBrl(plan.priceCents)}{plan.purchaseKind === "monthly" && " por mês"}</p>
          <p className="text-sm text-app-ink-muted">{plan.purchaseKind === "package" ? `${plan.maxActiveEvents} créditos · créditos válidos por ${plan.creditValidityDays ?? plan.periodDays} dias · publicação por ${plan.publicationPeriodDays ?? 30} dias` :
            `${plan.maxActiveEvents} eventos ativos`} · {plan.peoplePerEvent} pessoas por evento</p>
          {configured && (mode !== "test" || plan.purchaseKind !== "monthly" || settings?.testSeller) &&
            <CheckoutButton planId={String(plan._id)} monthly={plan.purchaseKind === "monthly"} testMode={mode === "test"} />}
          {configured && plan.purchaseKind === "monthly" && !settings?.testSeller &&
            <p className="text-sm text-app-ink-muted">Assinaturas de teste exigem uma conta vendedora de teste.</p>}
        </article>)}
      </div>
    </>}
  </section>;
}
