
import Link from "next/link";

const sections = [["Planos", "/admin/planos"], ["Assinaturas", "/admin/assinaturas"], ["Pagamentos", "/admin/pagamentos"], ["Webhooks", "/admin/webhooks"]] as const;

export function BillingNav({ current }: { current: (typeof sections)[number][0] }) {
  return <nav aria-label="Cobrança e assinaturas" className="flex w-fit flex-wrap rounded-full border border-app-line bg-app-surface p-1">
    {sections.map(([label, href]) => <Link key={href} href={href} aria-current={label === current ? "page" : undefined}
      className={`min-h-9 rounded-full px-4 py-2 text-sm font-semibold ${label === current ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:text-app-ink"}`}>{label}</Link>)}
  </nav>;
}
