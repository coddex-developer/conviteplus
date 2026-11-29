
import { redirect } from "next/navigation";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { BillingFormPanel, PlanAvailability, PlanForm } from "@/components/dashboard/billing-forms";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatBrl } from "@/lib/billing-display";
import PlanDB from "@/models/PlanDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const plans = await PlanDB.find().sort({ available: -1, _id: -1 }).lean();
  return <section className="premium-page space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Planos" description="Configure as ofertas mensais e os pacotes avulsos disponíveis." />
    <BillingNav current="Planos" />
    <BillingFormPanel title="Criar plano"><PlanForm /></BillingFormPanel>
    {plans.length === 0 && <p className="text-sm text-app-ink-muted">Nenhum plano registrado.</p>}
    {plans.map((plan) => <article key={String(plan._id)} className="flex flex-wrap justify-between gap-4 rounded-app-lg border border-app-line bg-app-surface p-4">
      <div className="space-y-1">
        <h2 className="font-semibold">{plan.name} <span className="text-sm font-normal text-app-ink-muted">· {plan.available ? "Disponível" : "Fora da oferta"}</span></h2>
        {plan.description && <p className="break-words text-sm">{plan.description}</p>}
        <p className="text-sm">{formatBrl(plan.priceCents)} · {plan.purchaseKind === "package"
          ? `${plan.maxActiveEvents} créditos · Créditos válidos por ${plan.creditValidityDays ?? plan.periodDays} dias · Publicação por ${plan.publicationPeriodDays ?? 30} dias`
          : plan.purchaseKind === "monthly" ? `Por mês · ${plan.maxActiveEvents} eventos ativos` : `Por ${plan.periodDays} dias · ${plan.maxActiveEvents} eventos ativos`}
          {plan.peoplePerEvent ? ` · ${plan.peoplePerEvent} pessoas por evento` : ""}
        </p>
      </div>
      <PlanAvailability id={String(plan._id)} available={plan.available} />
    </article>)}
  </section>;
}
