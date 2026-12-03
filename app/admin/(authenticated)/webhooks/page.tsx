import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/date-format";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import WebhookEventDB from "@/models/WebhookEventDB";

const resultLabels = { received: ["Recebido", "warning"], processed: ["Processado", "success"], failed: ["Falhou", "danger"] } as const;

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const events = await WebhookEventDB.find().sort({ lastReceivedAt: -1 }).limit(50).lean();
  return <section className="premium-page space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Webhooks" description="Notificações assinadas do Mercado Pago. Segredos e corpo das notificações nunca são exibidos. A URL e o segredo são configurados em Configurações > Mercado Pago." />
    <BillingNav current="Webhooks" />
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
  </section>;
}
