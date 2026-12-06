
import Link from "next/link";
import type { Types } from "mongoose";
import { formatBrl } from "@/lib/billing-display";
import PaymentDB from "@/models/PaymentDB";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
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
  if (organizationNames) return <section className="space-y-3 rounded-app-lg border border-app-line bg-app-surface p-3 sm:p-4">
    <h2 className="font-heading text-lg font-semibold">Histórico de pagamentos</h2>
    {!totalRows.length ? <p className="p-4 text-sm text-app-ink-muted">Nenhum pagamento encontrado.</p> : <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="bg-app-surface-muted text-app-ink-muted"><tr>{["Organização / referência", "Modalidade", "Método", "Data", "Valor", "Status", "Ações"].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
        <tbody>{totalRows.slice(0, 25).map(row => {
          const [label, tone] = row.partiallyRefunded ? ["Estorno parcial", "warning" as const] : statusLabels[row.status] ?? [row.status, "danger" as const];
          const modality = row.kind === "manual" ? "Recebimento manual" : row.kind === "monthly" ? "Mensal" : "Avulso";
          const method = row.paymentMethod ? methodLabels[row.paymentMethod] ?? row.paymentMethod : "Não informado";
          return <tr key={row.id} className="border-t border-app-line">
            <td className="p-3"><p className="font-semibold">{organizationNames.get(String(row.organizationId)) ?? String(row.organizationId)}</p><p className="text-xs text-app-ink-muted">{row.reference}</p></td>
            <td className="p-3">{modality}</td><td className="p-3">{method}</td><td className="p-3">{paymentDate.format(row.receivedAt)}</td><td className="p-3 font-semibold tabular-nums">{formatBrl(row.amountCents)}</td><td className="p-3"><Badge tone={tone}>{label}</Badge></td>
            <td className="p-3"><BillingFormPanel title="Detalhes"><dl className="grid gap-3 text-sm">
              {Object.entries({ "Organização": organizationNames.get(String(row.organizationId)) ?? String(row.organizationId), "Referência": row.reference, "Modalidade": modality, "Método": method, "Data": paymentDate.format(row.receivedAt), "Valor": formatBrl(row.amountCents), "Status": label, "Ambiente": row.mode, "Pagamento no provedor": row.providerPaymentId ?? "Não informado", "Pedido": row.orderId ?? "Não informado" }).map(([key, value]) => <div key={key} className="border-b border-app-line pb-2"><dt className="text-app-ink-muted">{key}</dt><dd className="break-all font-semibold">{value}</dd></div>)}
            </dl></BillingFormPanel></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <nav aria-label="Paginação dos pagamentos" className="flex gap-4 text-sm">
      {before && <Link className="underline" href={href}>Primeira página</Link>}
      {manualRows.length > 25 && <Link className="underline" href={`${href}${href.includes("?") ? "&" : "?"}antes=${rows[24]._id}`}>Pagamentos anteriores</Link>}
    </nav>
  </section>;
  return <div className="space-y-3">
    {!totalRows.length && <p className="text-sm text-app-ink-muted">Nenhum pagamento registrado nesta página.</p>}
    {organizationNames && <section className="overflow-hidden rounded-app-lg border border-app-line bg-app-surface">
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
        <thead className="bg-app-surface-muted text-app-ink-muted"><tr>{["Organização", "Referência", "Modalidade", "Valor", "Pagamento", "Data", "Status", "Ações"].map(label => <th scope="col" key={label} className="p-3 font-semibold">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-app-line">{totalRows.slice(0, 25).map(row => {
          const [label, tone] = row.partiallyRefunded ? ["Estorno parcial", "warning" as const] : statusLabels[row.status] ?? [row.status, "danger" as const];
          const kindLabel = row.kind === "monthly" ? "Mensal" : row.kind === "manual" ? "Registro manual" : "Avulso";
          const method = row.paymentMethod ? methodLabels[row.paymentMethod] ?? row.paymentMethod : "Não informado";
          const name = organizationNames.get(String(row.organizationId)) ?? String(row.organizationId);
          return <tr key={row.id} className="hover:bg-app-surface-muted/50"><td className="p-3 font-semibold">{name}</td><td className="p-3">{row.reference}</td><td className="p-3">{kindLabel}</td><td className="p-3 whitespace-nowrap tabular-nums">{formatBrl(row.amountCents)}</td><td className="p-3">{method}</td><td className="p-3 whitespace-nowrap">{paymentDate.format(row.receivedAt)}</td><td className="p-3"><Badge tone={tone}>{label}</Badge></td><td className="p-3"><BillingFormPanel title="Ver detalhes"><dl className="grid gap-3 text-sm">{[["Organização", name], ["Referência", row.reference], ["Modalidade", kindLabel], ["Valor", formatBrl(row.amountCents)], ["Método", method], ["Data", paymentDate.format(row.receivedAt)], ["Status", label], ["Pedido", row.orderId ?? "—"], ["Pagamento no provedor", row.providerPaymentId ?? "—"], ["Ambiente", row.mode]].map(([key, value]) => <div key={key} className="grid gap-1 border-b border-app-line pb-2"><dt className="text-app-ink-muted">{key}</dt><dd className="break-all font-medium">{value}</dd></div>)}</dl></BillingFormPanel></td></tr>;
        })}</tbody>
      </table></div>
    </section>}
    {!organizationNames && totalRows.slice(0, 25).map((row) => <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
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
      {manualRows.length > 25 && <Link className="underline" href={`${href}?antes=${rows[24]._id}`}>Pagamentos anteriores</Link>}
    </nav>
  </div>;
}
