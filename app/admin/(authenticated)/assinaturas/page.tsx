
import Link from "next/link";
import { redirect } from "next/navigation";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { BillingFormPanel, SubscriptionForm } from "@/components/dashboard/billing-forms";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { subscriptionStatus } from "@/lib/billing-display";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import OrganizationDB from "@/models/OrganizationDB";
import PlanDB from "@/models/PlanDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes } = await searchParams;
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const [organizations, plans, rows] = await Promise.all([
    OrganizationDB.find({}).select("name active").sort({ name: 1 }).lean(),
    PlanDB.find({ available: true, purchaseKind: { $nin: ["monthly", "package"] } }).select("name periodDays").sort({ name: 1 }).lean(),
    SubscriptionDB.find(before ? { _id: { $lt: before } } : {}).sort({ _id: -1 }).limit(26).lean(),
  ]);
  const organizationNames = new Map(organizations.map((row) => [String(row._id), row.name]));
  return <section className="premium-page space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Assinaturas" description="Ative, renove ou revogue acessos por organização." />
    <BillingNav current="Assinaturas" />
    <BillingFormPanel title="Ativar, renovar ou revogar">
      <SubscriptionForm organizations={organizations.filter((row) => row.active).map((row) => ({ id: String(row._id), name: row.name }))}
        plans={plans.map((row) => ({ id: String(row._id), name: `${row.name} · ${row.periodDays} dias` }))} />
    </BillingFormPanel>
    {!rows.length && <p className="text-sm text-app-ink-muted">Nenhuma assinatura nesta página.</p>}
    {rows.slice(0, 25).map((row) => <article key={String(row._id)} className="rounded-app-lg border border-app-line bg-app-surface p-4">
      <h2 className="font-semibold">{organizationNames.get(String(row.organizationId)) ?? String(row.organizationId)}</h2>
      <p className="text-sm">{row.planName} · {subscriptionStatus(row)} · Vencimento em {formatDateTimeInTimeZone(row.expiresAt)}</p>
    </article>)}
    <nav aria-label="Paginação" className="flex gap-4 text-sm">
      {before && <Link className="underline" href="/admin/assinaturas">Primeira página</Link>}
      {rows.length > 25 && <Link className="underline" href={`/admin/assinaturas?antes=${rows[24]._id}`}>Próxima página</Link>}
    </nav>
  </section>;
}
