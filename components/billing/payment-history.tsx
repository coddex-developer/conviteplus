
import Link from "next/link";
import { Types, type PipelineStage } from "mongoose";
import { formatBrl } from "@/lib/billing-display";
import PaymentDB from "@/models/PaymentDB";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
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

export async function PaymentHistory({ href, organizationId, organizationNames, before, adminFilters }: {
  href: string; organizationId?: Types.ObjectId; organizationNames?: Map<string, string>; before?: string; adminFilters?: { query: string; kind: string; status: string; method: string };
}) {
  if (organizationNames && adminFilters) {
    const query = adminFilters.query.toLocaleLowerCase("pt-BR");
    const ids = [...organizationNames].filter(([id, name]) => id.includes(query) || name.toLocaleLowerCase("pt-BR").includes(query)).map(([id]) => new Types.ObjectId(id));
    const escaped = adminFilters.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const searchMatch = query ? { $or: [{ organizationId: { $in: ids } }, { reference: { $regex: escaped, $options: "i" } }, { providerPaymentId: { $regex: escaped, $options: "i" } }] } : {};
    const statusGroups: Record<string, string[]> = { approved:["approved"], pending:["pending","awaiting_payment","checkout_created"], processing:["processing","in_process","authorized","reconciliation_required"], rejected:["rejected"], canceled:["canceled","cancelled","expired"], refunded:["refunded"], disputed:["disputed","charged_back","in_mediation"] };
    const methodGroups: Record<string, string[]> = { pix:["pix"], boleto:["bolbradesco"], card:["credit_card","visa","master","elo","amex","hipercard","debit_card","debvisa","debmaster"], balance:["account_money"] };
    const pipeline: PipelineStage[] = [
      { $match: { ...(organizationId ? {organizationId} : {}), ...(before ? {_id:{$lt:new Types.ObjectId(before)}} : {}) } },
      { $lookup: { from: CheckoutOrderDB.collection.name, localField: "checkoutId", foreignField: "_id", as: "order" } },
      { $set: { order: { $first: "$order" } } },
      { $project: { organizationId:1, reference:{$ifNull:["$order.planName", "$providerPaymentId"]}, amountCents:{$ifNull:["$order.amountCents", null]}, receivedAt:{$ifNull:["$paidAt","$providerUpdatedAt"]}, kind:"$order.kind", status:1, mode:1, providerPaymentId:1, paymentMethod:1, partiallyRefunded:{$eq:["$paymentState","partially_refunded"]}, orderId:"$checkoutId" } },
      { $unionWith: { coll: CheckoutOrderDB.collection.name, pipeline: [
        { $match: { ...(organizationId ? {organizationId} : {}), ...(before ? {_id:{$lt:new Types.ObjectId(before)}} : {}), paymentState:{$ne:"approved"} } },
        { $lookup: { from: CheckoutChargeDB.collection.name, localField:"_id", foreignField:"checkoutId", as:"charges" } },
        { $match: { "charges.0":{$exists:false} } },
        { $project: { organizationId:1, reference:"$planName", amountCents:1, receivedAt:"$createdAt", kind:1, status:"$paymentState", mode:1, orderId:"$_id", providerPaymentId:{$literal:null}, paymentMethod:{$literal:null}, partiallyRefunded:{$literal:false} } },
      ] } },
      { $unionWith: { coll: PaymentDB.collection.name, pipeline: [
        { $match: { ...(organizationId ? {organizationId} : {}), ...(before ? {_id:{$lt:new Types.ObjectId(before)}} : {}) } },
        { $project: { organizationId:1, reference:1, amountCents:1, receivedAt:1, kind:{$literal:"manual"}, status:{$literal:"approved"}, mode:{$literal:"manual"}, providerPaymentId:{$literal:null}, paymentMethod:{$literal:null}, orderId:{$literal:null}, partiallyRefunded:{$literal:false} } },
      ] } },
      { $match: { ...searchMatch, ...(adminFilters.kind ? {kind:adminFilters.kind} : {}), ...(adminFilters.status === "mediation" ? {mode:"production", status:"in_mediation", providerPaymentId:{$type:"string"}} : adminFilters.status === "partial" ? {partiallyRefunded:true} : statusGroups[adminFilters.status] ? {status:{$in:statusGroups[adminFilters.status]}, partiallyRefunded:false} : {}), ...(methodGroups[adminFilters.method] ? {paymentMethod:{$in:methodGroups[adminFilters.method]}} : adminFilters.method === "unknown" ? {paymentMethod:null} : {}) } },
      { $sort: {_id:-1} }, { $limit:26 },
    ];
    const adminRows = await CheckoutChargeDB.aggregate<{_id:Types.ObjectId; organizationId:Types.ObjectId; reference:string; amountCents:number|null; receivedAt:Date; kind?:string; status:string; mode:string; providerPaymentId?:string|null; paymentMethod?:string|null; orderId?:Types.ObjectId|null; partiallyRefunded:boolean}>(pipeline);
    return <section className="space-y-3 rounded-app-lg border border-app-line bg-app-surface p-3 sm:p-4">
      <h2 id="historico" className="font-heading text-lg font-semibold">Histórico de pagamentos</h2>
      {!adminRows.length ? <p className="p-4 text-sm text-app-ink-muted">Nenhum pagamento encontrado.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm">
        <thead className="bg-app-surface-muted text-app-ink-muted"><tr>{["Organização / referência","Modalidade","Método","Data","Valor","Status","Ações"].map(label=><th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
        <tbody>{adminRows.slice(0,25).map(row=>{
          const name=organizationNames.get(String(row.organizationId)) ?? String(row.organizationId);
          const [label,tone]=row.partiallyRefunded ? ["Estorno parcial","warning" as const] : statusLabels[row.status] ?? [row.status,"danger" as const];
          const modality=row.kind==="manual" ? "Recebimento manual" : row.kind==="monthly" ? "Mensal" : row.kind==="package" ? "Avulso" : "Não informada";
          const method=row.paymentMethod ? methodLabels[row.paymentMethod] ?? row.paymentMethod : "Não informado";
          const amount=row.amountCents===null ? "Não informado" : formatBrl(row.amountCents);
          const date=paymentDate.format(row.receivedAt);
          return <tr key={String(row._id)} className="border-t border-app-line"><td className="p-3"><p className="font-semibold">{name}</p><p className="text-xs text-app-ink-muted">{row.reference}</p></td><td className="p-3">{modality}</td><td className="p-3">{method}</td><td className="p-3">{date}</td><td className="p-3 font-semibold tabular-nums">{amount}</td><td className="p-3"><Badge tone={tone}>{label}</Badge></td><td className="p-3"><BillingFormPanel title="Detalhes"><dl className="grid gap-3 text-sm">{Object.entries({"Organização":name,"Referência":row.reference,"Modalidade":modality,"Método":method,"Data":date,"Valor":amount,"Status":label,"Ambiente":row.mode,"Pagamento no provedor":row.providerPaymentId ?? "Não informado","Pedido":row.orderId ? String(row.orderId) : "Não informado"}).map(([key,value])=><div key={key} className="border-b border-app-line pb-2"><dt className="text-app-ink-muted">{key}</dt><dd className="break-all font-semibold">{value}</dd></div>)}</dl></BillingFormPanel></td></tr>;
        })}</tbody></table></div>}
      <nav aria-label="Paginação dos pagamentos" className="flex gap-4 text-sm">{before && <Link className="underline" href={href}>Primeira página</Link>}{adminRows.length>25 && <Link className="underline" href={href+(href.includes("?")?"&":"?")+"antes="+adminRows[24]._id}>Pagamentos anteriores</Link>}</nav>
    </section>;
  }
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
    <h2 id="historico" className="font-heading text-lg font-semibold">Histórico de pagamentos</h2>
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
    {totalRows.slice(0, 25).map((row) => <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
      <div className="min-w-0 break-words">
        <div className="flex items-center gap-2">
          {row.kind === "manual" ? <Landmark className="size-4 text-app-brand" /> : <CreditCard className="size-4 text-app-brand" />}
          <h2 className="font-semibold">{row.reference}</h2>
        </div>
        <p className="mt-1 text-sm text-app-ink-muted">{paymentDate.format(row.receivedAt)}</p>
        {row.providerPaymentId && <p className="mt-1 text-xs text-app-ink-muted">Referência do provedor · {row.providerPaymentId}</p>}
        {row.paymentMethod && <p className="mt-1 text-xs text-app-ink-muted">Método confirmado · {methodLabels[row.paymentMethod] ?? row.paymentMethod}</p>}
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
