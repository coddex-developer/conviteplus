import { AppPage } from "@/components/ui/app-surfaces";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Metric } from "@/components/dashboard/admin-report-metric";
import { ArrowDownRight, ArrowUpRight, Star, UsersRound, MousePointerClick, Eye, Activity } from "lucide-react";
import { dashboardPeriods, getAdminDashboardMetrics } from "@/lib/admin-dashboard-metrics";
import { getHomeAnalytics } from "@/lib/home-analytics-report";

const number = new Intl.NumberFormat("pt-BR");
const signed = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });



function Compared({ value, unit = "%" }: { value: number | null; unit?: "%" | " p.p." }) {
  if (value === null) return <span>Sem base no período anterior</span>;
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      {value !== 0 && <Icon aria-hidden="true" className="size-3.5 text-app-brand-ink" />}
      <span className="font-semibold text-app-ink">{signed.format(value)}{unit}</span> vs. período anterior
    </span>
  );
}

function change(current: number, previous: number) {
  return previous > 0 ? (current - previous) / previous * 100 : null;
}

type DashboardProps = { searchParams: Promise<{ periodo?: string | string[] }> };

export default function DashboardPage({ searchParams }: DashboardProps) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando indicadores" />}>
      <ExecutiveOverview searchParams={searchParams} />
    </Suspense>
  );
}

async function ExecutiveOverview({ searchParams }: DashboardProps) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { periodo } = await searchParams;
  const days = periodo === "7" ? 7 : periodo === "90" ? 90 : 30;
  const [metrics, traffic] = await Promise.all([getAdminDashboardMetrics(days), getHomeAnalytics(days)]);
  const { current, previous } = metrics;
  const commonIcon = "size-4.5";
  return (
    <AppPage as="main" className="mx-auto max-w-6xl space-y-5 p-4 sm:p-7">
      <PageHeader title="Audiência e aquisição" description="Visitas à página inicial e novos organizadores." />
      <section className="space-y-4" aria-label="Marketing e audiência">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-heading text-xl font-semibold">Audiência e marketing</h2><p className="text-sm text-app-ink-muted">Página inicial (/) · últimos dias completos · Google Analytics 4</p></div>
          <nav aria-label="Período da audiência" className="flex flex-wrap gap-1 rounded-xl border border-app-line bg-app-surface p-1">
            {dashboardPeriods.map(period => <Link key={period} href={`/admin/marketing/audiencia?periodo=${period}`} prefetch={false} aria-current={days === period ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold ${days === period ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>{period} dias</Link>)}
          </nav>
        </div>
        {traffic.state !== "ready" ? <div className="rounded-xl border border-app-line bg-app-surface p-5 text-sm">
          <h3 className="font-semibold">{traffic.state === "unconfigured" ? "Analytics ainda não configurado" : "Analytics temporariamente indisponível"}</h3>
          <p className="mt-1 text-app-ink-muted">Conecte a propriedade GA4 e a credencial de leitura para visualizar dados reais. Nenhum dado fictício é exibido.</p>
        </div> : <>
          <div className="grid gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <Metric title="Visitantes da home" value={number.format(traffic.visitors)} icon={<UsersRound className={commonIcon} />}>Usuários distintos medidos no período</Metric>
            <Metric title="Visualizações" value={number.format(traffic.views)} icon={<Eye className={commonIcon} />}>Visualizações de /</Metric>
            <Metric title="Taxa de engajamento" value={percent.format(traffic.engagement)} icon={<Activity className={commonIcon} />}>{number.format(Math.round(traffic.avgSeconds))} segundos médios de engajamento por sessão iniciada na home</Metric>
            <Metric title="Cliques em criar convite" value={number.format(traffic.clicks)} icon={<MousePointerClick className={commonIcon} />}>Cliques medidos, não compras</Metric>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="rounded-xl border border-app-line bg-app-surface p-4">
              <h3 className="font-heading text-lg font-semibold">Acessos diários à home</h3>
              <p className="text-sm text-app-ink-muted">Usuários únicos por dia; não somar para obter visitantes únicos do período.</p>
              {traffic.daily.length === 0 ? <p className="mt-4 text-sm text-app-ink-muted">Ainda não há visitas medidas.</p> : <div className="mt-4 space-y-2">{traffic.daily.map(row => <div key={row.date} className="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs">
                <span>{row.date.slice(6,8)}/{row.date.slice(4,6)}</span><div className="h-3 rounded bg-app-surface-muted"><div className="h-full rounded bg-app-brand" style={{ width: (row.visitors / Math.max(1, ...traffic.daily.map(d => d.visitors)) * 100) + "%" }} /></div><span className="text-right tabular-nums">{number.format(row.visitors)}</span>
              </div>)}</div>}
            </section>
            <section className="rounded-xl border border-app-line bg-app-surface p-4">
              <h3 className="font-heading text-lg font-semibold">Origem das visitas</h3><p className="text-sm text-app-ink-muted">Sessões iniciadas na home: {number.format(traffic.sessions)}</p>
              <dl className="mt-3 divide-y divide-app-line text-sm">{traffic.channels.map(channel => <div key={channel.name} className="flex justify-between gap-3 py-2"><dt>{channel.name}</dt><dd className="tabular-nums">{number.format(channel.sessions)}</dd></div>)}</dl>
              {!traffic.channels.length && <p className="mt-3 text-sm text-app-ink-muted">Ainda não há origens medidas.</p>}
            </section>
          </div>
        </>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Metric title="Novos organizadores" value={number.format(current.organizations)} icon={<UsersRound className={commonIcon} />}><Compared value={change(current.organizations, previous.organizations)} /></Metric>
          <Metric title="Conversão de novos organizadores" value={current.organizations ? percent.format(current.converted / current.organizations) : "Sem cadastros"} icon={<Star className={commonIcon} />}>{number.format(current.converted)} compraram no mesmo período do cadastro · não é conversão atribuída a anúncios</Metric>
        </div>
        <section className="rounded-xl border border-app-line bg-app-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-heading text-lg font-semibold">Divulgação e SEO</h3><Link href="/admin/marketing" className="text-sm font-semibold text-app-brand-ink underline">Configurar remarketing</Link></div>
          <p className="mt-1 text-sm text-app-ink-muted">Gerencie campanhas nos serviços externos e acompanhe as visitas aqui. Nenhuma campanha é criada ou paga automaticamente.</p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-app-brand-ink">
            <a href="https://ads.google.com/" target="_blank" rel="noopener noreferrer">Google Ads</a>
            <a href="https://www.facebook.com/adsmanager/" target="_blank" rel="noopener noreferrer">Meta Ads</a>
            <a href="https://search.google.com/search-console/" target="_blank" rel="noopener noreferrer">Google Search Console</a>
            <a href="https://analytics.google.com/" target="_blank" rel="noopener noreferrer">Google Analytics</a>
          </div>
          <Link href="/admin/marketing#campanhas" className="inline-flex min-h-11 items-center text-app-brand-ink underline">Criar link de campanha</Link>
        </section>
      </section>
    </AppPage>
  );
}
