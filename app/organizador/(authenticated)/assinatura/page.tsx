import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, Crown, Ticket, UsersRound } from "lucide-react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import PlanDB from "@/models/PlanDB";
import { CheckoutCatalog } from "@/components/billing/checkout-catalog";
import { buttonVariants } from "@/components/ui/button";
import { formatBrl } from "@/lib/billing-display";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import SubscriptionDB from "@/models/SubscriptionDB";
import { SubscriptionManagementDialog } from "@/components/billing/subscription-management-dialog";

async function Billing() {
  const { organizationId } = await requireOrganizerPage();
  const [row, billing] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    getOrganizerBillingSummary(String(organizationId)),
  ]);
  const active = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  const scheduled = billing.subscriptionStatus === "cancellation_scheduled";
  const pastDue = billing.subscriptionStatus === "past_due";
  const limit = billing.monthlyUsage.limit;
  const manualRenewal = Boolean(active && row && row.status === "active" && !row.providerSubscriptionId && !row.pastDueAt && row.expiresAt.getTime() - Date.now() <= 7 * 86400000);
  const renewalMode = manualRenewal ? await mercadoPagoActiveMode() : null;
  const canRenew = manualRenewal && row && renewalMode ? Boolean(await PlanDB.exists({_id:row.planId, available:true,purchaseKind:"monthly",priceCents:{$gt:0}})) && (await getMercadoPagoCheckout(renewalMode)).availability.monthly : false;
  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-app-brand-ink">ConvitePlus</p><h1 className="mt-1 font-heading text-3xl font-semibold sm:text-4xl">Sua assinatura</h1></div>
      </div>
      {active && row ? (
        <section className="overflow-hidden rounded-[2rem] border border-app-brand/15 bg-app-surface shadow-app-sm">
          <div className="relative isolate overflow-hidden bg-app-brand-soft p-6 sm:p-9">
            <span aria-hidden="true" className="absolute -right-10 -top-16 size-64 rounded-full border-[24px] border-app-brand/10" />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-app-surface px-3 py-1.5 text-xs font-semibold text-app-success-ink"><CheckCircle2 className="size-4" /> Plano em uso</span>
              <h2 className="mt-4 flex flex-wrap items-center gap-3 font-heading text-4xl font-semibold text-app-brand-ink"><Crown className="size-8" /> {row.planName}</h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-app-brand-ink">Você tem acesso aos benefícios da sua assinatura. Seus créditos avulsos ficam guardados enquanto o plano estiver ativo.</p>
              <p className="mt-5 font-heading text-2xl font-semibold">{formatBrl(row.priceCents)} <span className="text-sm font-normal">/ mês</span></p>
            </div>
          </div>
          <div className="grid gap-5 p-6 sm:grid-cols-3 sm:p-8">
            <div><CalendarDays className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Cobertura até</p><p className="mt-1 font-semibold">{formatDateTimeInTimeZone(row.expiresAt)}</p><p className="mt-1 text-xs text-app-ink-muted">{scheduled ? "Renovação automática cancelada" : row.providerSubscriptionId ? "Cobrança recorrente pelo Mercado Pago" : "Renovação manual"}</p></div>
            <div><Ticket className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Eventos ativos</p><p className="mt-1 font-semibold">{limit === null ? `${billing.monthlyUsage.used} em uso · ilimitados` : `${billing.monthlyUsage.used} de ${limit}`}</p></div>
            <div><UsersRound className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Pessoas por evento</p><p className="mt-1 font-semibold">{row.peoplePerEvent}</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-app-line px-6 py-4 sm:px-8">
            {canRenew && row && renewalMode && <CheckoutButton planId={String(row.planId)} monthly testMode={renewalMode === "test"} renewal />}
            {!scheduled && <SubscriptionManagementDialog planName={row.planName} coverageUntil={row.expiresAt} />}
            {scheduled && <p className="text-sm text-app-ink-muted">Você poderá contratar novamente após o fim da cobertura atual.</p>}
          </div>
        </section>
      ) : (
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-app-brand-soft p-7 sm:p-10">
          <div aria-hidden="true" className="absolute -right-8 -top-10 hidden size-56 rounded-full border-[26px] border-app-brand/10 sm:block" />
          <div className="relative max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-app-brand-ink">{row ? "Volte a aproveitar seus benefícios" : "Mais liberdade para celebrar"}</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold leading-tight text-app-brand-ink sm:text-5xl">Organize mais. Preocupe-se menos.</h2>
            <p className="mt-4 leading-7 text-app-brand-ink">Publique com a frequência que precisa, acompanhe seus convidados e tenha o controle de cada celebração.</p>
            {row && <p className="mt-3 font-semibold">{pastDue ? "Há uma pendência na sua assinatura." : "Sua assinatura anterior não está ativa."}</p>}
            {pastDue && <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({className:"mt-5 w-full sm:w-auto"})}>Consultar pagamento pendente <ArrowRight className="size-4" /></Link>}
          </div>
        </section>
      )}
      {!active && !pastDue && <CheckoutCatalog monthlyOnly />}
      <section aria-label="Saldo de créditos avulsos" className="grid min-w-0 gap-4 rounded-[1.5rem] border border-app-line bg-app-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-col gap-3 min-[360px]:flex-row min-[360px]:items-start">
          <span className="grid size-12 shrink-0 place-items-center rounded-app-xl bg-app-accent-soft text-app-accent-ink"><Ticket className="size-6" /></span>
          <div className="min-w-0 flex-1 space-y-1"><p className="text-sm font-medium text-app-ink-muted">Créditos avulsos {active ? "preservados" : "disponíveis"}</p><p className="font-heading text-3xl font-semibold tabular-nums"><CreditOdometer value={billing.availableCredits} /></p><p className="text-sm leading-5 text-app-ink-muted">{active ? "Seu plano mensal está em uso. Os créditos ficam guardados, sem prazo de validade." : "Use seus créditos para publicar quando precisar. Eles não expiram."}</p></div>
        </div>
        <Link href="#creditos" className={buttonVariants({variant:"outline",className:"min-h-11 w-full justify-center sm:w-auto"})}>Comprar créditos <ArrowRight className="size-4 shrink-0" /></Link>
      </section>
      <CheckoutCatalog packagesOnly />
      <Link href="/organizador/ajuda" className={buttonVariants({variant:"ghost"})}>Precisa de ajuda para escolher?</Link>
    </section>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando assinatura" />}><Billing /></Suspense>;
}
