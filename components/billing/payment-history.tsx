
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
    }));
  const totalRows = [...digitalRows, ...rows.map((row) => ({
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
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={row.status === "approved" ? "success" : row.status === "pending" ? "warning" : "danger"}>{row.status === "approved" ? "Pago" : row.status === "pending" ? "Pendente" : row.status}</Badge>
        <p className="font-heading font-semibold">{formatBrl(row.amountCents)}</p>
      </div>
    </article>)}
    <nav aria-label="Paginação dos pagamentos" className="flex gap-4 text-sm">
      {before && <Link className="underline" href={href}>Primeira página</Link>}
      {rows.length > 25 && <Link className="underline" href={`${href}?antes=${rows[24]._id}`}>Pagamentos anteriores</Link>}
    </nav>
  </div>;
}
