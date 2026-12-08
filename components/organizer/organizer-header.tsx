"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Crown, Ticket } from "lucide-react";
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
  ticketingEnabled: boolean;
  canReceive: boolean;
};

function CreditBalance({ count }: { count: number }) {
  return <Link href="/organizador/assinatura" aria-label={`${count} ${count === 1 ? "crédito disponível" : "créditos disponíveis"}. Ver planos e pagamentos.`}
    className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-app-brand/15 bg-app-brand-soft px-2.5 py-1.5 text-xs font-semibold text-app-brand-ink tabular-nums hover:border-app-brand/50">
    <Ticket aria-hidden="true" className="size-4" /><CreditOdometer value={count} /> {count === 1 ? "crédito" : "créditos"}
  </Link>;
}

export function OrganizerDashboardShell({ children, organization, availableCredits, profile, activePlan, ticketingEnabled, canReceive }: Props) {
  const summary = <div className="flex min-w-0 flex-wrap items-center gap-2">
    {activePlan && <Link href="/organizador/assinatura" title={activePlan + " · plano em uso"} className="inline-flex max-w-full items-center gap-1 rounded-full bg-app-success-soft px-2 py-1 text-xs font-semibold text-app-success-ink"><Crown aria-hidden="true" className="size-4 shrink-0" /><span className="truncate">{activePlan}</span></Link>}
    {!activePlan && availableCredits > 0 && <CreditBalance count={availableCredits} />}
  </div>;
  const accountSummary = (activePlan || availableCredits > 0) ? <div className="grid gap-2 sm:grid-cols-2">
    {activePlan && <Link href="/organizador/assinatura" className="space-y-1 rounded-app-xl border border-app-line p-3"><Crown aria-hidden="true" className="size-5 text-app-success-ink" /><span className="block text-xs text-app-ink-muted">Plano mensal</span><strong className="block break-words text-sm">{activePlan}</strong><span className="block text-xs text-app-success-ink">Ativo · em uso</span></Link>}
    {availableCredits > 0 && <Link href="/organizador/assinatura" className="space-y-1 rounded-app-xl border border-app-line p-3"><Ticket aria-hidden="true" className="size-5 text-app-brand-ink" /><span className="block text-xs text-app-ink-muted">Créditos avulsos</span><strong className="block text-xl"><CreditOdometer value={availableCredits} /></strong><span className="block text-xs text-app-ink-muted">{activePlan ? "Preservados" : "Disponíveis"}</span></Link>}
  </div> : null;
  return <AppShell role="organizer" navigation={shellNavigation("organizer", { ticketingEnabled, canReceive })} organization={organization} profile={profile} notifications={<OrganizerRequestBell />} summary={summary} accountSummary={accountSummary} contentClassName="px-4 py-6 sm:px-6 sm:py-9 lg:px-8 print:py-0">
    {children}
  </AppShell>;
}
