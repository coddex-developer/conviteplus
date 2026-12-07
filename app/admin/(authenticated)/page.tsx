import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, CreditCard, Star, UsersRound, Wallet, MousePointerClick, Eye, ShoppingBag, Activity } from "lucide-react";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { dashboardPeriods, getAdminDashboardMetrics } from "@/lib/admin-dashboard-metrics";
import { CampaignLinkBuilder } from "@/components/dashboard/campaign-link-builder";
import { publicSiteOrigin } from "@/lib/public-site-seo";
import { getCommercialSales } from "@/lib/admin-commercial-sales";
import { getHomeAnalytics } from "@/lib/home-analytics-report";
import { formatBrl } from "@/lib/billing-display";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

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

function Metric({ title, value, icon, children }: {
  title: string; value: ReactNode; icon: ReactNode; children: ReactNode;
}) {
  return (
    <article className="flex min-w-0 items-start gap-3 rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink">
          {icon}
        </span>
      <div className="min-w-0 space-y-1">
        <h2 className="text-xs leading-tight font-medium text-app-ink">{title}</h2>
        <p className="font-heading text-xl leading-tight font-bold tracking-tight break-words tabular-nums">{value}</p>
        <div className="text-xs leading-5 text-app-ink-muted">{children}</div>
      </div>
    </article>
  );
}

type Series = { label: string; value: number }[];

function MonthChart({ id, title, detail, series, format, variant = "bars" }: {
  id: string; title: string; detail: string; series: Series; format: (value: number) => string; variant?: "area" | "bars";
}) {
  const max = Math.max(...series.map(({ value }) => value), 0);
  const points = series.map(({ value }, index) => ({
    x: (index + 0.5) / series.length * 100,
    y: max ? 100 - 90 * value / max : 100,
  }));
  const upperEdge = points.map(({ x, y }) => `${x}% ${y}%`).join(", ");
  const lowerEdge = [...points].reverse().map(({ x, y }) => `${x}% calc(${y}% + 2px)`).join(", ");
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
      <h2 id={id} className="font-heading text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-app-ink-muted">{detail}</p>
      {max === 0 ? (
        <p className="grid min-h-44 place-items-center text-center text-sm text-app-ink-muted">Nenhum registro nos meses exibidos.</p>
      ) : (
        <>
          <div aria-hidden="true" className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
            <div className="relative h-40 text-right text-[10px] text-app-ink-muted tabular-nums">
              <span className="absolute top-[10%] right-0 -translate-y-1/2">{format(max)}</span>
              <span className="flex h-full items-end">{format(0)}</span>
            </div>
            <div className="relative grid h-40 grid-cols-6 items-end border-b border-app-line">
              {[10, 40, 70].map((top) => <div key={top} className="absolute inset-x-0 border-t border-app-line" style={{ top: `${top}%` }} />)}
              {variant === "area" ? <>
                <div className="absolute inset-0 bg-linear-to-t from-app-brand/5 to-app-brand/40" style={{ clipPath: `polygon(${upperEdge}, ${points.at(-1)!.x}% 100%, ${points[0].x}% 100%)` }} />
                <div className="absolute inset-0 bg-app-brand" style={{ clipPath: `polygon(${upperEdge}, ${lowerEdge})` }} />
                {points.map(({ x, y }) => (
                  <span key={x} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-app-brand bg-app-surface"
                    style={{ top: `${y}%`, left: `${x}%` }} />
                ))}
              </> : series.map(({ label, value }) => (
                <div key={label} className="relative mx-auto w-3/5 max-w-12 rounded-t-md bg-linear-to-t from-app-brand/60 to-app-brand"
                  style={{ height: `${90 * value / max}%` }} />
              ))}
            </div>
            <div className="col-start-2 grid grid-cols-6 pt-2 text-center text-[10px] text-app-ink-muted sm:text-xs">
              {series.map(({ label }) => <span key={label}>{label}</span>)}
            </div>
          </div>
          <div className="mt-3"><BillingFormPanel title="Ver valores por mês" description="Consulte as informações do painel.">
            <dl className="mt-2 grid gap-1 border-t border-app-line pt-2 text-app-ink-muted">
              {series.map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className="tabular-nums">{format(value)}</dd></div>
              ))}
            </dl>
          </BillingFormPanel></div>
        </>
      )}
    </section>
  );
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
  const [metrics, sales, traffic] = await Promise.all([getAdminDashboardMetrics(days), getCommercialSales(), getHomeAnalytics(days)]);
  const { current, previous } = metrics;
  const m = sales.summary;
  const commonIcon = "size-4.5";
  const avgTicket = m.count ? Math.round(m.gross / m.count) : 0;
  const month = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: DEFAULT_TIME_ZONE }).format(new Date());
  const saleDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: DEFAULT_TIME_ZONE });
  const labels: Record<string, string> = { monthly: "Assinaturas", package: "Compras avulsas", unknown: "Outras ofertas" };
  const statuses: Record<string, string> = { approved: "Aprovado", refunded: "Estornado", charged_back: "Chargeback", in_mediation: "Em disputa", unverified: "Em conciliação" };
  return (
    <main className="premium-page mx-auto max-w-[100rem] space-y-5 p-4 sm:p-7">
      <PageHeader title="Visão geral do negócio" description="Vendas, clientes, aquisição e crescimento do ConvitePlus." />
      <section className="rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm"><h2 className="font-heading text-lg font-semibold">ConvitePlus Ingressos</h2><p className="text-sm text-app-ink-muted">Acompanhe inscrições, capacidade e check-ins separadamente das vendas de planos e créditos.</p><Link href="/admin/ingressos" className="mt-2 inline-flex min-h-10 items-center font-semibold text-app-brand-ink">Abrir gestão de ingressos</Link></section>
      <section aria-label="Faturamento do mês" className="space-y-3">
        <h2 className="font-heading text-lg font-semibold capitalize">{month} · até agora</h2>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
          <Metric title="Faturamento bruto do mês" value={formatBrl(m.gross)} icon={<Wallet className={commonIcon} />}>Cobranças reconhecidas em produção</Metric>
          <Metric title="Vendas do mês" value={number.format(m.count)} icon={<ShoppingBag className={commonIcon} />}>Inclui renovações; estornos exibidos separadamente</Metric>
          <Metric title="Ticket médio" value={formatBrl(avgTicket)} icon={<CreditCard className={commonIcon} />}>Valor bruto médio por cobrança</Metric>
          <Metric title="Receita após estornos" value={m.unverified ? "Em conciliação" : formatBrl(m.gross - m.refunds)} icon={<Wallet className={commonIcon} />}>{formatBrl(m.refunds)} em estornos · antes de taxas e impostos</Metric>
        </div>
      </section>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <MonthChart id="revenue-chart" title="Faturamento por mês" detail="Últimos seis meses, incluindo o mês em andamento." series={sales.monthly} format={formatBrl} variant="area" />
        <section className="rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
          <h2 className="font-heading text-lg font-semibold">Resumo comercial</h2>
          <dl className="mt-3 divide-y divide-app-line text-sm">
            <div className="flex justify-between gap-3 py-3"><dt>Organizações compradoras no mês</dt><dd className="font-semibold">{number.format(m.buyers)}</dd></div>
            <div className="flex justify-between gap-3 py-3"><dt>Assinaturas vigentes</dt><dd className="font-semibold">{number.format(metrics.activeSubscriptions)}</dd></div>
            {sales.byKind.map(row => <div key={row._id} className="flex justify-between gap-3 py-3"><dt>{labels[row._id] ?? "Outras ofertas"} · {number.format(row.count)} vendas</dt><dd className="font-semibold">{formatBrl(row.gross)}</dd></div>)}
          </dl>
          <Link href="/admin/pagamentos" className="mt-3 inline-flex min-h-10 items-center font-semibold text-app-brand-ink hover:underline">Consultar pagamentos</Link>
        </section>
      </div>
      <section className="rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-lg font-semibold">Últimas vendas</h2><Link href="/admin/pagamentos" className="text-sm font-semibold text-app-brand-ink hover:underline">Ver pagamentos</Link></div>
        {!sales.recent.length ? <p className="mt-5 text-sm text-app-ink-muted">Nenhuma venda reconhecida nos últimos seis meses.</p> :
          <ul className="mt-3 divide-y divide-app-line">{sales.recent.map(sale => <li key={sale.id} className="grid gap-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <div className="min-w-0"><p className="break-words font-semibold">{sale.customer}</p><p className="break-words text-xs text-app-ink-muted">{sale.organization}</p></div>
            <div><p className="break-words font-medium">{sale.plan}</p><p className="text-xs text-app-ink-muted">{saleDate.format(sale.date)}</p></div>
            <div className="sm:text-right"><p className="font-semibold tabular-nums">{formatBrl(sale.gross)}</p><p className="text-xs text-app-ink-muted">{statuses[sale.status] ?? sale.status}{sale.refund > 0 ? " · Estorno " + formatBrl(sale.refund) : ""}</p></div>
          </li>)}</ul>}
      </section>
      <section className="space-y-4" aria-label="Marketing e audiência">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-heading text-xl font-semibold">Audiência e marketing</h2><p className="text-sm text-app-ink-muted">Página inicial (/) · últimos dias completos · Google Analytics 4</p></div>
          <nav aria-label="Período da audiência" className="flex flex-wrap gap-1 rounded-xl border border-app-line bg-app-surface p-1">
            {dashboardPeriods.map(period => <Link key={period} href={`/admin?periodo=${period}`} prefetch={false} aria-current={days === period ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold ${days === period ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>{period} dias</Link>)}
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
          <CampaignLinkBuilder origin={publicSiteOrigin()} />
        </section>
      </section>
    </main>
  );
}
