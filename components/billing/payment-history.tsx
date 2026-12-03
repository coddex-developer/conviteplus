
import Link from "next/link";
import type { Types } from "mongoose";
import { formatBrl } from "@/lib/billing-display";
import PaymentDB from "@/models/PaymentDB";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { Badge } from "@/components/ui/badge";
import { CreditCard, Landmark } from "lucide-react";

const paymentDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: DEFAULT_TIME_ZONE });


const methodLabels: Record<string, string> = {
  pix: "Pix", account_money: "Saldo Mercado Pago", bolbradesco: "Boleto", debit_card: "Cartão de débito",
  credit_card: "Cartão de crédito", visa: "Cartão de crédito", master: "Cartão de crédito", elo: "Cartão de crédito",
  amex: "Cartão de crédito", hipercard: "Cartão de crédito", debvisa: "Cartão de débito", debmaster: "Cartão de débito",
};
const statusLabels: Record<string, [string, "success" | "warning" | "danger"]> = {
  approved: ["Pago", "success"], pending: ["Aguardando pagamento", "warning"], awaiting_payment: ["Aguardando pagamento", "warning"],
  checkout_created: ["Aguardando pagamento", "warning"], processing: ["Em processamento", "warning"],
  reconciliation_required: ["Em conciliação", "warning"], expired: ["Checkout expirado", "danger"],
  canceled: ["Cancelado", "danger"],   disputed: ["Em contestação", "danger"], in_process: ["Em processamento", "warning"],
  authorized: ["Em processamento", "warning"], rejected: ["Recusado", "danger"], cancelled: ["Cancelado", "danger"],
  refunded: ["Estornado", "danger"], charged_back: ["Em contestação", "danger"], in_mediation: ["Em contestação", "danger"],
};

export async function PaymentHistory({ href, organizationId, organizationNames, before }: {
  href: string; organizationId?: Types.ObjectId; organizationNames?: Map<string, string>; before?: string;
}) {
  const filter = { ...(organizationId ? { organizationId } : {}), ...(before ? { _id: { $lt: before } } : {}) };
  const [manualRows, charges, orders] = await Promise.all([
    PaymentDB.find(filter).sort({ _id: -1 }).limit(26).lean(),
    CheckoutChargeDB.find(filter).sort({ providerUpdatedAt: -1 }).limit(50).lean(),
    CheckoutOrderDB.find(filter).sort({ _id: -1 }).limit(50).lean(),
  ]);
  const orderMap = new Map(orders.map((order) => [String(order._id), order]));
  const rows = manualRows.slice(0, 25);
  const digitalRows = charges
    .slice(0, 25)
    .map((charge) => ({
      id: String(charge._id),
      reference: orderMap.get(String(charge.checkoutId))?.planName ?? `Pagamento ${charge.providerPaymentId.slice(-8)}`,
      amountCents: orderMap.get(String(charge.checkoutId))?.amountCents ?? 0,
      receivedAt: charge.paidAt ?? charge.providerUpdatedAt,
      kind: orderMap.get(String(charge.checkoutId))?.kind ?? "package",
      status: charge.status,
      organizationId: charge.organizationId,
      mode: charge.mode,
      eventId: orderMap.get(String(charge.checkoutId))?.eventId ?? null,
      providerPaymentId: charge.providerPaymentId,
      paymentMethod: charge.paymentMethod ?? null,
      partiallyRefunded: charge.paymentState === "partially_refunded",
      orderId: String(charge.checkoutId),
    }));
  const chargedOrders = new Set(charges.map((charge) => String(charge.checkoutId)));
  const pendingRows = orders
    .filter((order) => !chargedOrders.has(String(order._id)) && order.paymentState !== "approved")
    .slice(0, 25)
    .map((order) => ({
      id: String(order._id),
      reference: order.planName,
      amountCents: order.amountCents,
      receivedAt: order.createdAt,
      kind: order.kind,
      status: order.paymentState,
      organizationId: order.organizationId,
      mode: order.mode,
      eventId: order.eventId ?? null,
      providerPaymentId: null,
      paymentMethod: null,
      partiallyRefunded: false,
      orderId: String(order._id),
    }));
  const totalRows = [...digitalRows, ...pendingRows, ...rows.map((row) => ({
    id: String(row._id),
    reference: row.reference,
    amountCents: row.amountCents,
    receivedAt: row.receivedAt,
    kind: "manual" as const,
    status: "approved",
    organizationId: row.organizationId,
    mode: "manual" as const,
    eventId: null,
    providerPaymentId: null,
    paymentMethod: null,
    partiallyRefunded: false,
    orderId: null,
  }))].sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
  return <div className="space-y-3">
    {!totalRows.length && <p className="text-sm text-app-ink-muted">Nenhum pagamento registrado nesta página.</p>}
    {totalRows.slice(0, 25).map((row) => <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
      <div className="min-w-0 break-words">
        <div className="flex items-center gap-2">
          {row.kind === "manual" ? <Landmark className="size-4 text-app-brand" /> : <CreditCard className="size-4 text-app-brand" />}
          <h2 className="font-semibold">{row.reference}</h2>
        </div>
        {organizationNames && <p className="text-sm text-app-ink-muted">{organizationNames.get(String(row.organizationId)) ?? String(row.organizationId)}</p>}
        <p className="mt-1 text-sm text-app-ink-muted">{paymentDate.format(row.receivedAt)}</p>
        {row.providerPaymentId && <p className="mt-1 text-xs text-app-ink-muted">Referência do provedor · {row.providerPaymentId}</p>}
        {row.paymentMethod && <p className="mt-1 text-xs text-app-ink-muted">Método confirmado · {methodLabels[row.paymentMethod] ?? row.paymentMethod}</p>}
        {row.orderId && organizationNames && <p className="mt-1 text-xs text-app-ink-muted">Pedido · {row.orderId}</p>}
        {row.orderId && !organizationNames && ["pending", "awaiting_payment", "checkout_created", "processing", "reconciliation_required", "expired"].includes(row.status) && (
          <Link className="mt-2 inline-block text-sm underline" href={`/organizador/checkout/${row.orderId}`}>Verificar pagamento</Link>
        )}
      </div>
      <div className="flex items-center gap-2">
        {(() => {
          const [label, tone] = row.partiallyRefunded ? ["Estorno parcial", "warning" as const] : statusLabels[row.status] ?? [row.status, "danger" as const];
          return <Badge tone={tone}>{label}</Badge>;
        })()}
        <p className="font-heading font-semibold">{formatBrl(row.amountCents)}</p>
      </div>
    </article>)}
    <nav aria-label="Paginação dos pagamentos" className="flex gap-4 text-sm">
      {before && <Link className="underline" href={href}>Primeira página</Link>}
      {rows.length > 25 && <Link className="underline" href={`${href}?antes=${rows[24]._id}`}>Pagamentos anteriores</Link>}
    </nav>
  </div>;
}
