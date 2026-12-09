import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PlanDescription } from "@/components/billing/plan-description";
import Link from "next/link";
import { CalendarDays, Layers3, Package, SlidersHorizontal } from "lucide-react";
import { redirect } from "next/navigation";
import { PlanAvailability, PlanDelete, PlanEditor } from "@/components/dashboard/billing-forms";
import { PublicationCreditCostForm } from "@/components/dashboard/publication-credit-cost-form";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getPublicationCreditCost } from "@/lib/admin-settings";
import { formatBrl } from "@/lib/billing-display";
import PlanDB from "@/models/PlanDB";

const modalities = {
  manual: { label: "Ativação manual", icon: SlidersHorizontal },
  monthly: { label: "Assinatura mensal", icon: CalendarDays },
  package: { label: "Pacote avulso", icon: Package },
};

function PlanDetail({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-app-ink-muted">{label}</dt>
      <dd className="shrink-0 text-right font-semibold text-app-ink tabular-nums">{value}</dd>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { tipo } = await searchParams;
  const modality = tipo === "avulso" ? "package" : "monthly";
  const [plans, publicationCreditCost] = await Promise.all([
    PlanDB.find({ deletedAt: null, purchaseKind: modality }).sort({ available: -1, _id: -1 }).lean(),
    getPublicationCreditCost(),
  ]);
  const available = plans.filter((plan) => plan.available).length;

  return (
    <AppPage as="section" className="min-w-0 space-y-4 sm:space-y-5">
      <PageHeader
        title="Planos e créditos"
        description="Gerencie suas ofertas e assinaturas."
        className="gap-2"
      />
      <BillingNav current="Planos e créditos" />
      <nav aria-label="Modalidades do catálogo" className="grid grid-cols-2 gap-1 rounded-app-xl border border-app-line bg-app-surface p-1 sm:w-fit sm:min-w-[22rem]">
        <Link href="/admin/planos" aria-current={modality === "monthly" ? "page" : undefined} className={`grid min-h-11 min-w-0 place-items-center rounded-app-lg px-2 text-center text-xs font-semibold sm:px-4 sm:text-sm ${modality === "monthly" ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted"}`}>Mensalidades</Link>
        <Link href="/admin/planos?tipo=avulso" aria-current={modality === "package" ? "page" : undefined} className={`grid min-h-11 min-w-0 place-items-center rounded-app-lg px-2 text-center text-xs font-semibold sm:px-4 sm:text-sm ${modality === "package" ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted"}`}>Créditos avulsos</Link>
      </nav>
      {modality === "package" && <PublicationCreditCostForm initialCost={publicationCreditCost} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><h2 id="plan-catalog" className="font-heading text-base font-semibold text-app-ink">{modality === "package" ? "Pacotes de créditos" : "Planos mensais"}</h2><p className="text-xs text-app-ink-muted">{available} de {plans.length} disponíveis</p></div>
        <PlanEditor key={modality} modality={modality} />
      </div>
      {plans.length === 0 ? (
        <EmptyState
          icon={<Layers3 aria-hidden="true" className="size-5" />}
          title="Nenhum plano cadastrado"
          description="Crie um plano para definir o preço, a capacidade e a modalidade da oferta."
        />
      ) : (
        <section aria-labelledby="plan-catalog">
          <div className="grid min-w-0 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {plans.map((plan) => {
              const { _id, name, priceCents, periodDays, maxActiveEvents, peoplePerEvent, creditValidityDays, publicationPeriodDays } = plan;
              const purchaseKind = plan.purchaseKind ?? "manual";
              const description = plan.description ?? "";
              const id = String(_id);
              const { label, icon: Icon } = modalities[purchaseKind];

              return (
                <AppSurface as="article" key={id} className="flex min-w-0 flex-col overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-app-ink-muted">
                      <span className="grid size-9 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink">
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      {label}
                    </div>
                    <Badge tone={plan.available ? "success" : "neutral"}>{plan.available ? "Disponível" : "Fora da oferta"}</Badge>
                  </div>

                  <div className="min-w-0 flex-1 px-4 py-3">
                    <h3 className="font-heading text-xl font-semibold break-words text-app-ink">{name}</h3>
                    <PlanDescription description={description} rich={plan.descriptionRich} className="mt-1.5 text-app-ink-muted" />
                    <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                      <span className="font-heading text-2xl font-bold text-app-ink tabular-nums">{formatBrl(priceCents)}</span>
                      <span className="text-sm text-app-ink-muted">
                        {purchaseKind === "monthly" ? "por mês" : purchaseKind === "package" ? "por pacote" : `por ${periodDays} dias`}
                      </span>
                    </p>
                  </div>

                  <dl className="mx-4 mb-3 space-y-2 rounded-app-lg bg-app-surface-muted/40 px-3 py-2.5 text-sm">
                    <PlanDetail label={purchaseKind === "package" ? "Créditos de publicação" : "Eventos ativos"} value={maxActiveEvents ?? "Ilimitado"} />
                    {peoplePerEvent && <PlanDetail label="Pessoas por evento" value={peoplePerEvent} />}
                    {purchaseKind === "package" && (
                      <>
                        <PlanDetail label="Validade dos créditos" value="Sem validade" />
                        <PlanDetail label="Duração da publicação" value="Sem validade" />
                      </>
                    )}
                  </dl>

                  <footer className="flex flex-wrap items-center gap-1.5 border-t border-app-line px-3 py-2 sm:justify-between">
                    <PlanEditor plan={{
                      id, name, description, descriptionRich: plan.descriptionRich, priceCents, periodDays, maxActiveEvents: maxActiveEvents ?? null, purchaseKind,
                      peoplePerEvent: peoplePerEvent ?? undefined, creditValidityDays, publicationPeriodDays,
                    }} />
                    <PlanAvailability id={id} available={plan.available} />
                    <PlanDelete id={id} name={name} />
                  </footer>
                </AppSurface>
              );
            })}
          </div>
        </section>
      )}
    </AppPage>
  );
}
