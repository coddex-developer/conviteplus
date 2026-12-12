import type { ReactNode } from "react";
import { ArrowUpRight, Check, EyeOff, Wallet } from "lucide-react";
import { CreditCoins } from "@/components/ui/credit-coins";
import { Skeleton } from "@/components/ui/skeleton";

export type PublicationQuote = {
  code?: string;
  availableCredits: number;
  publicationCreditCost: number;
  publicationAllowed: boolean;
  existingPublicationRight?: boolean;
  benefitKind: "monthly" | "package" | null;
  subscriptionStatus: string;
  subscription: { planName?: string; expiresAt?: string } | null;
  monthlyUsage: { used: number; limit: number | null };
  message: string;
};
export type PublicationQuoteResponse = {
  entitlements: PublicationQuote;
  event?: { eventName: string; image?: string; localCoverPending?: boolean; published?: boolean };
};

export async function fetchPublicationQuote(eventId: string, signal?: AbortSignal): Promise<PublicationQuoteResponse> {
  const response = await fetch("/api/organizador/checkout?eventId="+encodeURIComponent(eventId)+"&view=publication", {cache:"no-store",signal});
  const result = await response.json() as PublicationQuoteResponse & {message?:string};
  if (!response.ok || !result.entitlements) throw Error(result.message || "Não foi possível consultar os benefícios da publicação.");
  return result;
}
export function hasPublicationSubscription(quote: PublicationQuote) {
  return quote.subscriptionStatus === "active" || quote.subscriptionStatus === "cancellation_scheduled";
}
export function canPublishWithMonthlyPlan(quote: PublicationQuote) {
  return hasPublicationSubscription(quote) && quote.publicationAllowed && quote.benefitKind === "monthly" && !quote.existingPublicationRight;
}
export function monthlyPublicationMessage(quote: PublicationQuote) {
  if (quote.code === "GUEST_LIMIT_EXCEEDED") return "O plano atual não comporta a quantidade de pessoas deste evento.";
  if (quote.code === "PLAN_LIMIT_REACHED" || (quote.monthlyUsage.limit !== null && quote.monthlyUsage.used >= quote.monthlyUsage.limit)) return "Seu plano atingiu o limite de eventos ativos. Gerencie seus eventos ou consulte sua assinatura.";
  return "Não foi possível publicar pelo seu plano. Consulte sua assinatura.";
}
const number = new Intl.NumberFormat("pt-BR");
export function PublicationBanner({kind,children,compact=false}:{kind:"publish"|"pause"|"paused"|"insufficient";children:ReactNode;compact?:boolean}) {
  const warning=kind==="pause"||kind==="insufficient",done=kind==="paused";
  const Icon=kind==="insufficient"?Wallet:kind==="pause"?EyeOff:done?Check:ArrowUpRight;
  return <header className={`relative isolate flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-app-line ${compact?"min-h-20 px-4 py-2 pr-10 sm:px-5":"min-h-32 p-5 pr-8 sm:p-6"} ${warning?"bg-app-warning-soft text-app-warning-ink":done?"bg-app-success-soft text-app-success-ink":"bg-app-brand-soft text-app-brand-ink"}`}>
    <div className={`relative z-10 min-w-0 ${compact?"space-y-1":"space-y-3"}`}>
      <span className="grid size-10 place-items-center rounded-full bg-app-surface shadow-app-xs"><Icon aria-hidden="true" className="size-5"/></span>
      <p className="text-xs font-bold uppercase tracking-[.12em]">{children}</p>
    </div>
    <svg aria-hidden="true" viewBox="0 0 190 124" className={`pointer-events-none w-[38%] max-w-44 shrink-0 ${compact?"h-16 sm:h-20":"h-28"}`} fill="none">
      <circle cx="108" cy="59" r="49" fill="currentColor" opacity=".08"/><circle cx="108" cy="59" r="58" stroke="currentColor" opacity=".14"/>
      <g transform="rotate(-9 92 57)"><rect x="25" y="20" width="119" height="78" rx="12" fill="var(--app-surface)" stroke="currentColor" strokeWidth="1.7"/>
      <path d="M26 29L79 66Q84 70 90 66L143 29M28 90L66 59M142 90L105 59" stroke="currentColor" opacity=".52" strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M64 43H108" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".4"/></g>
      <circle cx="142" cy="85" r="25" fill="var(--app-surface)" stroke="currentColor" strokeWidth="2"/>
      {kind==="insufficient"?<><path d="M133 85H151M142 76V94" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><circle cx="142" cy="85" r="16" stroke="currentColor" opacity=".35"/></>:kind==="pause"?<path d="M131 85H153" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>:done?<path d="M130 85L138 93L154 77" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>:<path d="M132 94L152 76M132 76H152V96" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>}
      <path d="M8 30H20M14 24V36M163 15H175M169 9V21M169 61H181M175 55V67" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" opacity=".55"/>
    </svg>
  </header>;
}
export function PublicationBalance({quote,mode}:{quote:PublicationQuote;mode:"publish"|"pause"|"insufficient"}) {
  const cost=quote.publicationCreditCost,balance=quote.availableCredits;
  const rows=mode==="pause"?[{label:"Saldo disponível",value:balance},{label:"Desconto na despublicação",value:0},{label:"Próxima publicação avulsa",value:cost}]:mode==="insufficient"?[{label:"Saldo disponível",value:balance},{label:"Custo da publicação",value:cost},{label:"Créditos que faltam",value:Math.max(0,cost-balance)}]:[{label:"Saldo disponível",value:balance},{label:"Desconto ao publicar",value:cost},{label:"Saldo após publicar",value:Math.max(0,balance-cost)}];
  return <section className="overflow-hidden rounded-2xl border border-app-line bg-app-surface-muted/60">
    <div className="flex items-center gap-2 border-b border-app-line px-4 py-3"><CreditCoins size={30}/><p className="font-semibold">Créditos de publicação</p></div>
    <dl className="divide-y divide-app-line px-4">{rows.map(({label,value},i)=><div key={label} className="flex min-w-0 flex-wrap items-baseline justify-between gap-1 py-3"><dt className="text-sm text-app-ink-muted">{label}</dt><dd className={`font-heading text-lg font-bold tabular-nums ${i===2?"text-app-brand-ink":""}`}>{mode==="publish"&&i===1?"−":""}{number.format(value)} <small className="text-xs font-medium">{value===1?"crédito":"créditos"}</small></dd></div>)}</dl>
    <p className="border-t border-app-line px-4 py-2 text-xs text-app-ink-muted">Saldo de créditos compatíveis com este evento.</p>
  </section>;
}

export function PublicationQuoteSkeleton({showEvent=true}:{showEvent?:boolean}) {
  return <div role="status" aria-label="Consultando benefícios da publicação" data-publication-skeleton className="space-y-3">
    <span className="sr-only">Consultando benefícios da publicação…</span>
    <div aria-hidden="true" className="space-y-3">
      {showEvent&&<div className="flex min-w-0 items-center gap-3 rounded-xl border border-app-line p-3"><Skeleton className="size-12 shrink-0 rounded-lg motion-reduce:animate-none"/><Skeleton className="h-5 w-3/5 motion-reduce:animate-none"/></div>}
      <section className="overflow-hidden rounded-2xl border border-app-line bg-app-surface-muted/60">
        <div className="flex items-center gap-2 border-b border-app-line px-4 py-3"><Skeleton className="size-[30px] shrink-0 rounded-full motion-reduce:animate-none"/><Skeleton className="h-5 w-3/5 motion-reduce:animate-none"/></div>
        <div className="divide-y divide-app-line px-4">{[0,1,2].map(row=><div key={row} className="flex h-12 items-center justify-between gap-3"><Skeleton className="h-4 w-[45%] motion-reduce:animate-none"/><Skeleton className="h-5 w-[28%] motion-reduce:animate-none"/></div>)}</div>
        <div className="border-t border-app-line px-4 py-3"><Skeleton className="h-3 w-4/5 motion-reduce:animate-none"/></div>
      </section>
    </div>
  </div>;
}
