import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AutomationCatalog, RetryButton, type AutomationRow } from "@/components/dashboard/automation-catalog";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/date-format";
import { previewWithBrandLogo } from "@/lib/email-brand-shared";
import { resolveBrandOrigin } from "@/lib/email-brand";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { NOTIFICATION_CATALOG } from "@/lib/notifications/catalog";
import { renderNotificationEmail } from "@/lib/notifications/layout";
import { getAutomationOverview, getFunnelMetrics } from "@/lib/notifications/metrics";
import dbConnect from "@/lib/mongodb";
import { getNotificationSettings } from "@/lib/notifications/outbox";
import { SAMPLE_PAYLOAD } from "@/lib/notifications/samples";
import NotificationOutboxDB, { NOTIFICATION_CATEGORIES, NOTIFICATION_STATUSES } from "@/models/NotificationOutboxDB";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

const statusLabels: Record<string, [string, "success" | "warning" | "danger"]> = {
  scheduled: ["Agendada", "warning"], processing: ["Em envio", "warning"], accepted: ["Aceita pelo SMTP", "success"],
  uncertain: ["Sem confirmação", "warning"], failed: ["Falhou", "danger"], cancelled: ["Cancelada", "warning"], suppressed: ["Suprimida", "warning"],
};
const PAGE = 25;

async function Automations({ searchParams }: Props) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  await dbConnect();
  const query = await searchParams;
  const activeMode = await mercadoPagoActiveMode();
  const mode = query.modo === "test" || query.modo === "production" ? query.modo : activeMode;
  const days = [7, 30, 90].includes(Number(query.dias)) ? Number(query.dias) : 30;
  const status = (NOTIFICATION_STATUSES as readonly string[]).includes(query.estado ?? "") ? query.estado : undefined;
  const category = (NOTIFICATION_CATEGORIES as readonly string[]).includes(query.categoria ?? "") ? query.categoria : undefined;
  const before = /^[a-f0-9]{24}$/i.test(query.antes ?? "") ? query.antes : undefined;

  const filter: Record<string, unknown> = {
    mode, ...(status ? { status } : {}), ...(category ? { category } : {}), ...(before ? { _id: { $lt: before } } : {}),
  };
  const [overview, funnel, settings, origin, history] = await Promise.all([
    getAutomationOverview(mode, days), getFunnelMetrics(mode, days), getNotificationSettings(), resolveBrandOrigin(),
    NotificationOutboxDB.find(filter as never).sort({ _id: -1 }).limit(PAGE + 1).lean(),
  ]);

  const previewOrigin = origin ?? "";
  const rows: AutomationRow[] = Object.entries(NOTIFICATION_CATALOG).map(([type, def]) => {
    const html = renderNotificationEmail(def.render(SAMPLE_PAYLOAD), previewOrigin || "https://exemplo.invalid").html;
    return {
      type, label: def.label, category: def.category, audience: def.audience, trigger: def.trigger, essential: def.essential,
      enabled: settings[type].enabled, delayMinutes: settings[type].delayMinutes,
      lastRun: overview.lastRun[type] ? formatDateTime(overview.lastRun[type].toISOString()) : null,
      counts: overview.perType[type] ?? {},
      preview: previewOrigin ? previewWithBrandLogo(html, previewOrigin) : html,
    };
  });

  const page = history.slice(0, PAGE);
  const link = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams(Object.entries({ modo: mode, dias: String(days), estado: status, categoria: category, ...extra }).flatMap(([key, value]) => value ? [[key, value]] : []));
    return `/admin/automacoes?${params}`;
  };
  const total = Object.values(overview.totals).reduce((sum, value) => sum + value, 0);

  return (
    <AppPage as="section" className="space-y-6 p-4 sm:p-7">
      <PageHeader eyebrow="Comunicação" title="Automações" description="Notificações transacionais, de evento e do funil de recuperação. “Aceita pelo SMTP” não significa entregue nem lida." />
      <div className="rounded-2xl border border-app-line bg-app-surface p-4 text-sm text-app-ink-muted">Comprovantes de pagamentos aprovados continuam no fluxo financeiro existente. <Link href="/admin/pagamentos" className="underline">Ver pagamentos</Link>. Os lembretes comerciais começam desativados; ative apenas os que deseja utilizar. Compras de teste não disparam mensagens para clientes.</div>
      <nav aria-label="Filtros" className="flex flex-wrap gap-2 text-sm">
        {(["production", "test"] as const).map((value) => (
          <Link key={value} href={link({ modo: value, antes: undefined })} aria-current={mode === value ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 ${mode === value ? "border-app-brand bg-app-brand-soft font-semibold" : "border-app-line"}`}>{value === "production" ? "Produção" : "Teste"}</Link>
        ))}
        {[7, 30, 90].map((value) => (
          <Link key={value} href={link({ dias: String(value), antes: undefined })} aria-current={days === value ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 ${days === value ? "border-app-brand bg-app-brand-soft font-semibold" : "border-app-line"}`}>{value} dias</Link>
        ))}
      </nav>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Total", total], ["Agendadas", overview.totals.scheduled ?? 0], ["Aceitas pelo SMTP", overview.totals.accepted ?? 0], ["Falhas", overview.totals.failed ?? 0],
          ["Canceladas", overview.totals.cancelled ?? 0], ["Suprimidas", overview.totals.suppressed ?? 0], ["Sem confirmação", overview.totals.uncertain ?? 0]].map(([label, value]) => (
          <div key={String(label)} className="rounded-[1.25rem] border border-app-line bg-app-surface p-4">
            <dt className="text-sm text-app-ink-muted">{label}</dt><dd className="mt-2 font-heading text-3xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Funil de recuperação</h2>
        <p className="text-sm text-app-ink-muted">Denominador: mensagens aceitas pelo SMTP no período. Conversão atribuída: marco real alcançado em até 7 dias após o envio (atribuição por proximidade, não prova de causalidade).</p>
        <div className="overflow-x-auto rounded-[1.25rem] border border-app-line bg-app-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-app-ink-muted"><tr><th className="p-3">Etapa</th><th className="p-3">Enviadas</th><th className="p-3">Convertidas</th><th className="p-3">Taxa</th><th className="p-3">Canceladas</th><th className="p-3">Suprimidas</th></tr></thead>
            <tbody>
              {Object.entries(funnel).map(([type, row]) => (
                <tr key={type} className="border-t border-app-line">
                  <td className="p-3 font-medium">{NOTIFICATION_CATALOG[type].label}</td><td className="p-3 tabular-nums">{row.sent}</td><td className="p-3 tabular-nums">{row.converted}</td>
                  <td className="p-3 tabular-nums">{row.sent ? `${Math.round((row.converted / row.sent) * 100)}%` : "—"}</td><td className="p-3 tabular-nums">{row.cancelled}</td><td className="p-3 tabular-nums">{row.suppressed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Catálogo</h2>
        <AutomationCatalog rows={rows} />
      </section>

      <section className="space-y-3">
        <h2 id="historico" className="font-heading text-xl font-semibold">Histórico</h2>
        <nav aria-label="Filtrar histórico" className="flex flex-wrap gap-2 text-sm">
          <Link href={link({ estado: "", antes: undefined })} className="rounded-full border border-app-line px-3 py-1.5">Todos os estados</Link>
          {NOTIFICATION_STATUSES.map((value) => <Link key={value} href={link({ estado: value, antes: undefined })} className={`rounded-full border px-3 py-1.5 ${status === value ? "border-app-brand bg-app-brand-soft font-semibold" : "border-app-line"}`}>{statusLabels[value][0]}</Link>)}
          {NOTIFICATION_CATEGORIES.map((value) => <Link key={value} href={link({ categoria: category === value ? "" : value, antes: undefined })} className={`rounded-full border px-3 py-1.5 ${category === value ? "border-app-brand bg-app-brand-soft font-semibold" : "border-app-line"}`}>{value}</Link>)}
        </nav>
        {page.length === 0 ? <EmptyState title="Nenhuma notificação registrada" /> : (
          <ul className="divide-y divide-app-line rounded-[1.25rem] border border-app-line bg-app-surface">
            {page.map((row) => {
              const [label, tone] = statusLabels[row.status] ?? [row.status, "warning" as const];
              return (
                <li key={String(row._id)} className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={tone}>{label}</Badge>
                    <span className="font-medium">{NOTIFICATION_CATALOG[row.type]?.label ?? row.type}</span>
                    {row.status === "failed" && <RetryButton id={String(row._id)} />}
                  </div>
                  <p className="break-all text-xs text-app-ink-muted">
                    Destinatário {String(row.recipientUserId)} · organização {row.organizationId ? String(row.organizationId) : "—"}{row.eventId ? ` · evento ${String(row.eventId)}` : ""}{row.orderId ? ` · pedido ${String(row.orderId)}` : ""}
                  </p>
                  <p className="text-xs text-app-ink-muted">Agendada para {formatDateTime(row.scheduledAt.toISOString())} · tentativas {row.attempts}{row.sentAt ? ` · aceita em ${formatDateTime(row.sentAt.toISOString())}` : ""}</p>
                  {(row.reason || row.error) && <p className="break-words text-sm">{row.reason}{row.reason && row.error ? " · " : ""}{row.error}</p>}
                </li>
              );
            })}
          </ul>
        )}
        {history.length > PAGE && <Link className="text-sm underline" href={link({ antes: String(page[page.length - 1]._id) })}>Mais antigas</Link>}
      </section>
    </AppPage>
  );
}

export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando automações" />}><Automations {...props} /></Suspense>;
}
