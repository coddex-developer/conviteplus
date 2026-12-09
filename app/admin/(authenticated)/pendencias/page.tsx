import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getAdminWorkQueue } from "@/features/platform/server/admin-work-queue";
import { AdminWorkQueue, selectAdminQueues } from "@/features/platform";
import { AppPage } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";

type Props = { searchParams: Promise<{ area?: string; estado?: string }> };
async function Inbox({ searchParams }: Props) {
  if (!await hasValidAdminSession()) redirect("/admin/entrar");
  const query = await searchParams;
  const rows = await getAdminWorkQueue();
  const filtered = selectAdminQueues(rows, query.area, query.estado);
  return <AppPage className="mx-auto max-w-6xl space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Operação" title="Pendências" description="Escolha a fila e siga para a ação correspondente. Contagens limitadas a 1.000 por fila; pedidos podem aparecer em mais de uma categoria." actions={<Link href="/admin/pendencias" className="inline-flex min-h-11 items-center rounded-app-lg border border-app-line px-4 font-semibold">Atualizar filas</Link>} />
    <AdminSearchFilters action="/admin/pendencias" query="" search={false} filters={[
      { name: "area", label: "Área", value: query.area ?? "", options: [{value:"financeiro",label:"Financeiro"},{value:"comunicacao",label:"Comunicação"},{value:"atendimento",label:"Atendimento"}] },
      { name: "estado", label: "Exibição", value: query.estado ?? "", options: [{value:"todas",label:"Incluir filas zeradas"}] },
    ]} />
    <p className="text-sm text-app-ink-muted">{filtered.length} filas exibidas. Aceitação pelo SMTP não comprova entrega. Vendas de teste e receitas de produção permanecem separadas.</p>
    <AdminWorkQueue rows={filtered} />
    <nav aria-label="Diagnóstico e solicitações" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-app-brand-ink"><Link className="inline-flex min-h-11 items-center underline" href="/admin/notificacoes">Solicitações e alterações de convidados</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/saude">Saúde do banco</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/prontidao">Prontidão da plataforma</Link></nav>
  </AppPage>;
}
export default function Page(props: Props) { return <Suspense fallback={<PageSpinner label="Consultando filas administrativas" />}><Inbox {...props} /></Suspense>; }
