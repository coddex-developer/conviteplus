import Link from "next/link";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { AppPage } from "@/components/ui/app-surfaces";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/date-format";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import WebhookEventDB from "@/models/WebhookEventDB";

const resultLabels = { received: ["Recebido", "warning"], processed: ["Processado", "success"], failed: ["Falhou", "danger"] } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ modo?: string; estado?: string; pagina?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  const mode = query.modo === "production" || query.modo === "test" ? query.modo : undefined;
  const state = query.estado === "received" || query.estado === "processed" || query.estado === "failed" ? query.estado : undefined;
  const page = Math.min(1000, Math.max(1, Number.parseInt(query.pagina ?? "1",10) || 1));
  const params = new URLSearchParams({ ...(mode ? { modo: mode } : {}), ...(state ? { estado: state } : {}) });
  const href = (target: number) => { const values = new URLSearchParams(params); if (target > 1) values.set("pagina", String(target)); return "/admin/webhooks" + (values.size ? "?" + values : ""); };
  const rows = await WebhookEventDB.find({ ...(mode ? { mode } : {}), ...(state ? { result: state } : {}) }).sort({ lastReceivedAt: -1, _id: -1 }).skip((page-1)*50).limit(51).maxTimeMS(5000).lean();
  const events = rows.slice(0,50);
  return <AppPage as="section" className="space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Plataforma" title="Webhooks" description="Notificações assinadas do Mercado Pago. Segredos e corpo das notificações nunca são exibidos. A URL e o segredo são configurados em Configurações > Mercado Pago." />
    <Link href="/admin/configuracoes/mercado-pago" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink underline">Abrir configuração do Mercado Pago</Link>
    <AdminSearchFilters action="/admin/webhooks" query="" search={false} filters={[
      { name:"modo",label:"Ambiente",value:mode??"",options:[{value:"production",label:"Produção"},{value:"test",label:"Teste"}] },
      { name:"estado",label:"Resultado",value:state??"",options:Object.entries(resultLabels).map(([value,[label]])=>({value,label})) },
    ]} />
    {events.length === 0 ? <EmptyState title="Nenhuma notificação válida recebida" /> : (
      <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
        {events.map((event) => {
          const [label, tone] = resultLabels[event.result];
          return <li key={String(event._id)} className="space-y-1 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={tone}>{label}</Badge>
              <span className="font-medium">{event.type}</span>
              <span className="text-xs text-app-ink-muted">{event.mode === "production" ? "Produção" : "Teste"}</span>
            </div>
            <p className="break-all text-xs text-app-ink-muted">Recurso {event.resourceId} · tentativas {event.attempts} · última em {formatDateTime(event.lastReceivedAt.toISOString())}</p>
            {event.error && <p className="break-words text-sm text-app-danger-ink">{event.error}</p>}
          </li>;
        })}
      </ul>
    )}
    <nav aria-label="Paginação dos webhooks" className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>Página {page} · até 50 registros</span><div className="flex gap-4">{page > 1 && <Link className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline" href={href(page-1)}>Anterior</Link>}{rows.length > 50 && page < 1000 && <Link className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline" href={href(page+1)}>Próxima</Link>}</div></nav>
  </AppPage>;
}
