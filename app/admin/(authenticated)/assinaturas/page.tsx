import { AppPage } from "@/components/ui/app-surfaces";

import Link from "next/link";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { BillingFormPanel, SubscriptionForm } from "@/components/dashboard/billing-forms";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { subscriptionStatus } from "@/lib/billing-display";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import OrganizationDB from "@/models/OrganizationDB";
import PlanDB from "@/models/PlanDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; busca?: string; plano?: string; status?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, busca, plano, status } = await searchParams;
  const query = typeof busca === "string" ? busca.trim().slice(0, 100) : "";
  const selectedPlan = typeof plano === "string" && /^[a-f0-9]{24}$/i.test(plano) ? plano : "";
  const statusOptions = [{value:"active",label:"Ativa"},{value:"expired",label:"Vencida"},{value:"revoked",label:"Revogada"},{value:"past_due",label:"Pagamento atrasado"},{value:"cancellation_scheduled",label:"Cancelamento agendado"}];
  const selectedStatus = statusOptions.some(option => option.value === status) ? status! : "";
  const now = new Date();
  const normal = { revokedAt: null, pastDueAt: null, status: { $nin: ["past_due" as const, "cancellation_scheduled" as const] } };
  const statusFilter = selectedStatus === "revoked" ? { revokedAt: { $ne: null } } :
    selectedStatus === "past_due" ? { revokedAt: null, $or: [{ status: "past_due" as const }, { pastDueAt: { $ne: null } }] } :
    selectedStatus === "cancellation_scheduled" ? { revokedAt: null, pastDueAt: null, status: "cancellation_scheduled" as const } :
    selectedStatus === "active" ? { ...normal, expiresAt: { $gt: now } } :
    selectedStatus === "expired" ? { ...normal, expiresAt: { $lte: now } } : {};
  const organizations = await OrganizationDB.find({}).select("name active").sort({ name: 1 }).lean();
  const matching = organizations.filter(row => row.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")) || String(row._id).includes(query));
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const [plans, rows, filterPlans] = await Promise.all([
    PlanDB.find({ available: true, deletedAt: null, purchaseKind: "monthly" }).select("name periodDays").sort({ name: 1 }).lean(),
    SubscriptionDB.find({ ...statusFilter, ...(before ? { _id: { $lt: new Types.ObjectId(before) } } : {}), ...(query ? { organizationId: { $in: matching.map(row => row._id) } } : {}), ...(selectedPlan ? { planId: new Types.ObjectId(selectedPlan) } : {}) }).sort({ _id: -1 }).limit(26).lean(),
    PlanDB.find({ purchaseKind: { $ne: "package" } }).select("name").sort({ name: 1 }).lean(),
  ]);
  const pageLink = (cursor?: string) => `/admin/assinaturas?${new URLSearchParams({ ...(query ? { busca: query } : {}), ...(selectedPlan ? { plano: selectedPlan } : {}), ...(selectedStatus ? { status: selectedStatus } : {}), ...(cursor ? { antes: cursor } : {}) })}`;
  const organizationNames = new Map(organizations.map((row) => [String(row._id), row.name]));
  return <AppPage as="section" className="space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Assinaturas" description="Ative, renove ou revogue acessos por organização." />
    <BillingNav current="Assinaturas" />
    <BillingFormPanel title="Gerenciar assinatura" floating>
      <SubscriptionForm organizations={organizations.filter((row) => row.active).map((row) => ({ id: String(row._id), name: row.name }))}
        plans={plans.map((row) => ({ id: String(row._id), name: `${row.name} · ${row.periodDays} dias` }))} />
    </BillingFormPanel>
    <section className="overflow-hidden rounded-app-lg border border-app-line bg-app-surface">
      <div className="border-b border-app-line"><AdminSearchFilters key={pageLink(before)} action="/admin/assinaturas" query={query} placeholder="Buscar organização" filters={[
        {name:"plano",label:"Plano",value:selectedPlan,options:filterPlans.map(plan => ({value:String(plan._id),label:plan.name}))},
        {name:"status",label:"Status",value:selectedStatus,options:statusOptions},
      ]} /></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-app-surface-muted text-app-ink-muted"><tr>{["Organização","Plano","Status","Ativação","Vencimento"].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody>{rows.slice(0,25).map(row => <tr key={String(row._id)} className="border-t border-app-line">
            <td className="p-3 font-semibold">{organizationNames.get(String(row.organizationId)) ?? String(row.organizationId)}</td><td className="p-3">{row.planName}</td><td className="p-3">{subscriptionStatus(row)}</td><td className="p-3">{formatDateTimeInTimeZone(row.startedAt)}</td><td className="p-3">{formatDateTimeInTimeZone(row.expiresAt)}</td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p className="p-5 text-sm text-app-ink-muted">Nenhuma assinatura encontrada.</p>}
      </div>
    </section>
    <nav aria-label="Paginação" className="flex gap-4 text-sm">
      {before && <Link className="underline" href={pageLink()}>Primeira página</Link>}
      {rows.length > 25 && <Link className="underline" href={pageLink(String(rows[24]._id))}>Próxima página</Link>}
    </nav>
  </AppPage>;
}
