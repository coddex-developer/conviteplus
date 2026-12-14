import { requestTimeMs } from "@/lib/server-request-time";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, ReceiptText, Ticket, UsersRound } from "lucide-react";
import { PlanArtwork } from "@/components/billing/plan-artwork";
import { monthlyPlanAppearance } from "@/lib/billing/plan-appearance";
import { CreditCoins } from "@/components/ui/credit-coins";
import { PageSpinner } from "@/components/ui/page-spinner";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import PlanDB from "@/models/PlanDB";
import { buttonVariants } from "@/components/ui/button";
import { formatBrl } from "@/lib/billing-display";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { SubscriptionManagementDialog } from "@/components/billing/subscription-management-dialog";

async function Billing() {
  const { organizationId, userId } = await requireOrganizerPage();
  const [row, billing, owner] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    getOrganizerBillingSummary(String(organizationId)),
    OrganizationMemberDB.exists({ organizationId, userId, role: "owner", active: true }),
  ]);
  const active = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  const scheduled = billing.subscriptionStatus === "cancellation_scheduled";
  const hasCredits = billing.availableCredits > 0;
  if (!(active && row) && !hasCredits) return <AppPage as="section" className="space-y-6"><PageHeader title="Assinatura e créditos" description="Consulte sua cobertura e escolha como publicar seus próximos convites." actions={<Link href="/organizador/assinatura/pagamentos" aria-label="Histórico de pagamentos" title="Histórico de pagamentos" className={buttonVariants({ variant: "outline", className: "min-h-11 min-w-11 shrink-0 gap-2" })}><ReceiptText aria-hidden="true" className="size-5" /><span className="hidden sm:inline">Histórico de pagamentos</span></Link>} /><AppSurface className="space-y-4 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">{row ? "Sua cobertura não está ativa" : "Prepare seu primeiro convite"}</h2><p className="max-w-2xl text-sm leading-6 text-app-ink-muted">{row ? `Consulte os pagamentos e as opções disponíveis para continuar. A última cobertura de ${row.planName} tem data de término em ${formatDateTimeInTimeZone(row.expiresAt)}.` : "Você pode começar por um rascunho e revisar as opções disponíveis antes de publicar."}</p><div className="flex flex-wrap gap-2"><Link href="/organizador/assinatura/ofertas" className={buttonVariants({})}>Ver opções disponíveis</Link><Link href="/organizador/eventos" className={buttonVariants({ variant: "outline" })}>Ver meus eventos</Link></div></AppSurface></AppPage>;
  const limit = billing.monthlyUsage.limit;
  const now = await requestTimeMs();
  const manualRenewal = Boolean(active && row && row.status === "active" && !row.providerSubscriptionId && !row.pastDueAt && row.expiresAt.getTime() - now <= 7 * 86400000);
  const renewalMode = manualRenewal ? await mercadoPagoActiveMode() : null;
  const canRenew = manualRenewal && row && renewalMode ? Boolean(await PlanDB.exists({_id:row.planId, available:true,purchaseKind:"monthly",priceCents:{$gt:0}})) && (await getMercadoPagoCheckout(renewalMode)).availability.monthly : false;
  return (
    <AppPage as="section" className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="font-heading text-3xl font-semibold sm:text-4xl">{active && row ? (hasCredits ? "Assinatura e créditos" : "Sua assinatura") : "Seus créditos"}</h1></div>
        <Link href="/organizador/assinatura/pagamentos" aria-label="Histórico de pagamentos" title="Histórico de pagamentos" className={buttonVariants({ variant: "outline", className: "min-h-11 min-w-11 shrink-0 gap-2" })}><ReceiptText aria-hidden="true" className="size-5" /><span className="hidden sm:inline">Histórico de pagamentos</span></Link>
      </div>
      {active && row ? (
        <section className={`overflow-hidden rounded-[2rem] border bg-app-surface shadow-app-sm cp-plan-${monthlyPlanAppearance(row.planName)} cp-plan-card`}>
          <div className="relative isolate overflow-hidden cp-plan-banner p-6 sm:p-9">
            <span aria-hidden="true" className="absolute -right-10 -top-16 size-64 rounded-full border-[24px] border-current/10" />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-app-surface px-3 py-1.5 text-xs font-semibold text-app-success-ink"><CheckCircle2 className="size-4" />{scheduled ? "Cancelamento programado" : "Plano em uso"}</span>
              <h2 className="mt-4 flex flex-wrap items-center gap-3 font-heading text-4xl font-semibold"><PlanArtwork name={row.planName} size={56} /> {row.planName}</h2>
              <p className="mt-3 max-w-lg text-sm leading-6">Você tem acesso aos benefícios da sua assinatura.{hasCredits && " Seus créditos avulsos ficam guardados enquanto o plano estiver ativo."}</p>
              <p className="mt-5 font-heading text-2xl font-semibold">{formatBrl(row.priceCents)} <span className="text-sm font-normal">/ mês</span></p>
            </div>
          </div>
          <div className="grid gap-5 p-6 sm:grid-cols-3 sm:p-8">
            <div><CalendarDays className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Cobertura até</p><p className="mt-1 font-semibold">{formatDateTimeInTimeZone(row.expiresAt)}</p><p className="mt-1 text-xs text-app-ink-muted">{scheduled ? "Renovação automática cancelada" : row.providerSubscriptionId ? "Cobrança recorrente pelo Mercado Pago" : "Renovação manual"}</p></div>
            <div><Ticket className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Eventos ativos</p><p className="mt-1 font-semibold">{limit === null ? `${billing.monthlyUsage.used} em uso · ilimitados` : `${billing.monthlyUsage.used} de ${limit}`}</p></div>
            <div><UsersRound className="mb-2 size-5 text-app-brand-ink" /><p className="text-xs text-app-ink-muted">Pessoas por evento</p><p className="mt-1 font-semibold">{row.peoplePerEvent}</p></div>
          </div>
          {row.pendingPlanName && row.pendingChangeEffectiveAt && <div className="mx-6 mb-4 rounded-app-lg bg-app-warning-soft p-4 text-sm text-app-warning-ink"><strong>Alteração programada: {row.pendingPlanName}</strong><p className="mt-1">Prevista para {formatDateTimeInTimeZone(row.pendingChangeEffectiveAt)}{row.pendingPriceCents != null ? ` · ${formatBrl(row.pendingPriceCents)} por mês` : ""}. Os benefícios e o preço atuais seguem válidos até essa data.</p></div>}
          <div className="flex flex-wrap items-center gap-3 border-t border-app-line px-6 py-4 sm:px-8">
            {canRenew && row && renewalMode && <CheckoutButton planId={String(row.planId)} monthly testMode={renewalMode === "test"} renewal appearance={monthlyPlanAppearance(row.planName)} />}
            {!scheduled && owner && <><SubscriptionManagementDialog planName={row.planName} coverageUntil={row.expiresAt} /><SubscriptionManagementDialog planName={row.planName} coverageUntil={row.expiresAt} cancelOnly /></>}
            {!scheduled && !owner && <p className="text-sm text-app-ink-muted">Somente o proprietário da organização pode alterar ou cancelar a assinatura.</p>}
            {scheduled && <p className="text-sm text-app-ink-muted">Você poderá contratar novamente após o fim da cobertura atual.</p>}
          </div>
        </section>
      ) : null}
      {hasCredits && <section aria-label="Saldo de créditos avulsos" className="grid min-w-0 gap-4 rounded-[1.5rem] border border-app-line bg-app-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-col gap-3 min-[360px]:flex-row min-[360px]:items-start">
          <span className="grid size-12 shrink-0 place-items-center rounded-app-xl bg-app-accent-soft text-app-accent-ink"><CreditCoins size={34} /></span>
          <div className="min-w-0 flex-1 space-y-1"><p className="text-sm font-medium text-app-ink-muted">Créditos avulsos {active ? "preservados" : "disponíveis"}</p><p className="font-heading text-3xl font-semibold tabular-nums"><CreditOdometer value={billing.availableCredits} /></p><p className="text-sm leading-5 text-app-ink-muted">{active ? "Seu plano mensal está em uso. Os créditos ficam guardados, sem prazo de validade." : `Cada publicação avulsa utiliza ${billing.publicationCreditCost} ${billing.publicationCreditCost === 1 ? "crédito" : "créditos"}. Seu saldo não expira.`}</p></div>
        </div>
        <Link href="/organizador/assinatura/ofertas?tipo=creditos" className={buttonVariants({variant:"outline",className:"min-h-11 w-full justify-center sm:w-auto"})}>Comprar créditos <ArrowRight className="size-4 shrink-0" /></Link>
      </section>}
      {active && row && <Link href="/organizador/assinatura/ofertas?tipo=mensal" className={buttonVariants({variant:"outline"})}>Ver planos disponíveis</Link>}
    </AppPage>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando assinatura" />}><Billing /></Suspense>;
}
