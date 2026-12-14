"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCoins } from "@/components/ui/credit-coins";
import { PlanArtwork } from "@/components/billing/plan-artwork";
import { monthlyPlanAppearance } from "@/lib/billing/plan-appearance";
import { PremiumCrown } from "@/components/ui/premium-crown";
import { AppShell } from "@/components/dashboard/app-shell";
import { shellNavigation } from "@/components/dashboard/app-shell-navigation";
import { CreditOdometer } from "@/components/organizer/credit-odometer";
import { OrganizerRequestBell } from "@/components/organizer/organizer-request-bell";

type Props = {
  children: ReactNode;
  organization: string;
  availableCredits: number;
  profile: { name: string; email: string; picture: string | null };
  activePlan: string | null;
  planValidity: string | null;
  canBuyPlans: boolean;
  canBuyCredits: boolean;
  ticketingEnabled: boolean;
  canReceive: boolean;
};

function CreditBalance({ count }: { count: number }) {
  return <Link href="/organizador/assinatura" aria-label={`${count} ${count === 1 ? "crédito disponível" : "créditos disponíveis"}. Ver planos e pagamentos.`}
    className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-app-brand/15 bg-app-brand-soft px-2.5 py-1.5 text-xs font-semibold text-app-brand-ink tabular-nums hover:border-app-brand/50">
    <CreditCoins size={24} className="shrink-0" /><CreditOdometer value={count} /> {count === 1 ? "crédito" : "créditos"}
  </Link>;
}

export function OrganizerDashboardShell({ children, organization, availableCredits, profile, activePlan, planValidity, canBuyPlans, canBuyCredits, ticketingEnabled, canReceive }: Props) {
  const pathname = usePathname();
  if (/^\/organizador\/eventos\/[^/]+\/visualizar\/?$/.test(pathname)) return <main id="main-content" className="min-h-dvh min-w-0 w-full bg-app-canvas">{children}</main>;
  const planCard = activePlan ? <div className={`flex min-w-0 items-center gap-2.5 rounded-app-xl border cp-plan-${monthlyPlanAppearance(activePlan)} cp-plan-card cp-plan-banner p-3`}>
    <PlanArtwork name={activePlan} size={36} className="shrink-0" />
    <div className="min-w-0"><strong className="block break-words text-sm">{activePlan}</strong>{planValidity && <p className="mt-1 text-xs leading-snug">Válido até {planValidity}</p>}</div>
  </div> : null;
  const creditCard = !activePlan && availableCredits > 0 ? <div className="space-y-2 rounded-app-xl border border-app-line bg-app-brand-soft p-3 text-app-brand-ink">
    <Link href="/organizador/assinatura" className="flex items-center gap-2"><CreditCoins size={24} className="shrink-0" /><div><p className="text-xs font-semibold">Créditos disponíveis</p><strong className="text-lg tabular-nums"><CreditOdometer value={availableCredits} /></strong></div></Link>
    {canBuyCredits && <Link href="/organizador/assinatura/ofertas?tipo=creditos" className="block text-xs font-semibold underline underline-offset-2">Comprar créditos</Link>}
  </div> : null;
  const offerCard = !activePlan && availableCredits === 0 && (canBuyPlans || canBuyCredits) ? <Link href={canBuyPlans ? "/organizador/assinatura/ofertas?tipo=mensal" : "/organizador/assinatura/ofertas?tipo=creditos"} className="flex items-center gap-2.5 rounded-app-xl border border-app-line bg-app-surface-muted p-3 text-sm font-semibold text-app-ink hover:bg-app-brand-soft">
    {canBuyPlans ? <PremiumCrown size={30} className="shrink-0" /> : <CreditCoins size={24} className="shrink-0" />}<span>{canBuyPlans ? "Conhecer planos Premium" : "Conhecer créditos"}</span>
  </Link> : null;
  const sidebarAccount = planCard ?? creditCard ?? offerCard;
  const accountSummary = <div className="space-y-2">{planCard}{availableCredits > 0 && <CreditBalance count={availableCredits} />}{offerCard}</div>;
  return <AppShell role="organizer" navigation={shellNavigation("organizer", { ticketingEnabled, canReceive })} organization={organization} profile={profile} notifications={<OrganizerRequestBell />} accountSummary={accountSummary} sidebarAccount={sidebarAccount} compactSidebarAccount={activePlan ? <PlanArtwork name={activePlan} size={28} className="mx-auto" label={activePlan} /> : availableCredits > 0 ? <span className="block text-center text-xs font-semibold tabular-nums"><CreditOdometer value={availableCredits} /></span> : null} contentClassName="px-4 py-6 sm:px-6 sm:py-9 lg:px-8 print:py-0">
    {children}
  </AppShell>;
}
