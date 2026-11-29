
import Link from "next/link";
import type { Types } from "mongoose";
import { formatBrl } from "@/lib/billing-display";
import PaymentDB from "@/models/PaymentDB";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

const paymentDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: DEFAULT_TIME_ZONE });


export async function PaymentHistory({ href, organizationId, organizationNames, before }: {
  href: string; organizationId?: Types.ObjectId; organizationNames?: Map<string, string>; before?: string;
}) {
  const rows = await PaymentDB.find({ ...(organizationId ? { organizationId } : {}), ...(before ? { _id: { $lt: before } } : {}) })
    .sort({ _id: -1 }).limit(26).lean();
  return <div className="space-y-3">
    {!rows.length && <p className="text-sm text-app-ink-muted">Nenhum pagamento registrado nesta página.</p>}
    {rows.slice(0, 25).map((row) => <article key={String(row._id)} className="flex flex-wrap items-start justify-between gap-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
      <div className="min-w-0 break-words">
        <h2 className="font-semibold">{row.reference}</h2>
        {organizationNames && <p className="text-sm text-app-ink-muted">{organizationNames.get(String(row.organizationId)) ?? String(row.organizationId)}</p>}
        <p className="text-sm text-app-ink-muted">{paymentDate.format(row.receivedAt)}</p>
      </div>
      <p className="font-medium">{formatBrl(row.amountCents)}</p>
    </article>)}
    <nav aria-label="Paginação dos pagamentos" className="flex gap-4 text-sm">
      {before && <Link className="underline" href={href}>Primeira página</Link>}
      {rows.length > 25 && <Link className="underline" href={`${href}?antes=${rows[24]._id}`}>Pagamentos anteriores</Link>}
    </nav>
  </div>;
}
