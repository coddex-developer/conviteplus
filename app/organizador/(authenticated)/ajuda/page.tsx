import Link from "next/link";
import { AppSurface } from "@/components/ui/app-surfaces";
import { supportLabels } from "@/lib/support-display";
import { buttonVariants } from "@/components/ui/button";

import { SupportCenter } from "@/components/support/support-center";
import { requireOrganizerPage } from "@/lib/organizer-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; chamado?: string; situacao?: string }> }) {
  const [scope, { antes, chamado, situacao }] = await Promise.all([requireOrganizerPage(), searchParams]);
  const status = typeof situacao === "string" && Object.hasOwn(supportLabels, situacao) ? situacao as keyof typeof supportLabels : undefined;
  return <div className="space-y-6">{!chamado && <nav aria-label="Estado dos chamados" className="flex flex-wrap gap-2"><Link href="/organizador/ajuda" className={buttonVariants({ variant: !status ? "secondary" : "outline" })} aria-current={!status ? "page" : undefined}>Todos os chamados</Link>{Object.entries(supportLabels).map(([value, label]) => <Link key={value} href={`/organizador/ajuda?situacao=${value}`} className={buttonVariants({ variant: status === value ? "secondary" : "outline" })} aria-current={status === value ? "page" : undefined}>{label}</Link>)}</nav>}<SupportCenter role="organizer" scope={{ requesterRole: "organizer", requesterId: scope.userId, organizationId: scope.organizationId }}
    before={antes} selected={chamado} status={status} />{!chamado && <AppSurface className="space-y-3 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">Encontre o próximo passo</h2><ul className="divide-y divide-app-line">{[{ href: "/organizador/eventos", title: "Preparar ou publicar um evento", text: "Abra o evento para ver o checklist, editar o convite e acompanhar os convidados." }, { href: "/organizador/assinatura", title: "Entender minha cobertura e meus pagamentos", text: "Consulte a validade, os créditos e o histórico antes de escolher outra oferta." }, { href: "/organizador/conta/seguranca", title: "Cuidar do acesso e da privacidade", text: "Gerencie suas sessões, o contato público e a autenticação financeira." }].map(item => <li key={item.href}><Link href={item.href} className="block py-3"><strong className="text-sm text-app-brand-ink">{item.title}</strong><p className="mt-1 text-sm text-app-ink-muted">{item.text}</p></Link></li>)}</ul></AppSurface>}</div>;
}
