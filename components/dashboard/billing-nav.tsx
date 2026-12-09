
import Link from "next/link";

const sections = [["Planos e créditos", "/admin/planos"], ["Assinaturas", "/admin/assinaturas"], ["Pagamentos", "/admin/pagamentos"]] as const;

export function BillingNav({ current }: { current: (typeof sections)[number][0] }) {
  return <nav aria-label="Cobrança e assinaturas" className="grid w-full grid-cols-3 gap-1 rounded-app-xl border border-app-line bg-app-surface p-1 sm:w-fit">
    {sections.map(([label, href]) => <Link key={href} href={href} aria-current={label === current ? "page" : undefined}
      className={`grid min-h-11 min-w-0 place-items-center rounded-app-lg px-1.5 text-center text-xs font-semibold sm:px-4 sm:text-sm ${label === current ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`} aria-label={label}>{label === "Planos e créditos" ? "Planos" : label}</Link>)}
  </nav>;
}
