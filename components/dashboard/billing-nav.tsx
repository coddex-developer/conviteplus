
import Link from "next/link";

const sections = [["Planos", "/admin/planos"], ["Assinaturas", "/admin/assinaturas"], ["Pagamentos", "/admin/pagamentos"]] as const;

export function BillingNav({ current }: { current: (typeof sections)[number][0] }) {
  return <nav aria-label="Cobrança e assinaturas" className="flex flex-wrap gap-4 text-sm">
    {sections.map(([label, href]) => <Link key={href} href={href} aria-current={label === current ? "page" : undefined}
      className={label === current ? "font-semibold underline underline-offset-4" : "underline underline-offset-4"}>{label}</Link>)}
  </nav>;
}
