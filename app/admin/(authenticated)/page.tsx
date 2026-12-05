import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, CreditCard, Mail, Package, Star, UsersRound, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { dashboardPeriods, getAdminDashboardMetrics } from "@/lib/admin-dashboard-metrics";
import { formatBrl } from "@/lib/billing-display";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

const number = new Intl.NumberFormat("pt-BR");
const signed = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const calendarDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: DEFAULT_TIME_ZONE });
const chartColors = ["#7c3aed", "#a855f7", "#6d28d9", "#c084fc", "#4f46e5", "#64748b"];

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
          <details className="mt-3 text-sm">
            <summary className="w-fit cursor-pointer font-medium text-app-brand-ink">Ver valores por mês</summary>
            <dl className="mt-2 grid gap-1 border-t border-app-line pt-2 text-app-ink-muted">
              {series.map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className="tabular-nums">{format(value)}</dd></div>
              ))}
            </dl>
          </details>
        </>
      )}
    </section>
  );
}

function CreditChart({ rows }: { rows: { label: string; count: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const segments = rows.map(({ count }, index) => {
    const included = rows.slice(0, index).reduce((sum, row) => sum + row.count, 0);
    return `${chartColors[index]} ${included / total * 100}% ${(included + count) / total * 100}%`;
  });

  return (
    <section aria-labelledby="credits-chart" className="min-w-0 rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
      <h2 id="credits-chart" className="font-heading text-lg font-semibold">Uso dos créditos por pacote</h2>
      <p className="mt-1 text-sm text-app-ink-muted">Créditos debitados em publicações no período.</p>
      {total === 0 ? (
        <p className="grid min-h-44 place-items-center text-center text-sm text-app-ink-muted">Nenhum crédito consumido no período.</p>
      ) : (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
          <div aria-hidden="true" className="grid size-32 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(${segments.join(", ")})` }}>
            <div className="grid size-24 place-content-center rounded-full bg-app-surface text-center">
              <span className="font-heading text-xl font-semibold tabular-nums">{number.format(total)}</span>
              <span className="text-xs text-app-ink-muted">créditos</span>
            </div>
          </div>
          <ul className="min-w-36 flex-1 space-y-2 text-sm">
            {rows.map(({ label, count }, index) => (
              <li key={index} className="flex items-baseline gap-2">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: chartColors[index] }} />
                <span className="flex-1 break-words">{label}</span>
                <span className="shrink-0 text-xs text-app-ink-muted tabular-nums">{number.format(count)} ({percent.format(count / total)})</span>
              </li>
            ))}
          </ul>
        </div>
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
  const metrics = await getAdminDashboardMetrics(days);
  const { current, previous } = metrics;
  const currentConversion = current.organizations ? current.converted / current.organizations : null;
  const previousConversion = previous.organizations ? previous.converted / previous.organizations : null;
  const conversionChange = currentConversion !== null && previousConversion !== null
    ? (currentConversion - previousConversion) * 100 : null;
  const adjustedRevenue = current.finance.gross - current.finance.refunds;
  const previousAdjusted = previous.finance.gross - previous.finance.refunds;
  const yesterday = new Date(metrics.end.valueOf() - 1);
  const previousEnd = new Date(metrics.start.valueOf() - 1);
  const commonIcon = "size-4.5";

  return (
    <main className="premium-page mx-auto max-w-[100rem] space-y-5 p-4 [--app-brand:#6d28d9] [--app-brand-ink:#5b21b6] [--app-brand-soft:#ede9fe] [--app-ink-muted:#626979] sm:p-7 dark:[--app-brand:#a78bfa] dark:[--app-brand-ink:#ddd6fe] dark:[--app-brand-soft:#382354] dark:[--app-ink-muted:#b5b2c2]">
      <PageHeader
        title="Dashboard executivo"
        description="Visão geral do negócio e da utilização da plataforma."
        actions={(
          <nav aria-label="Período dos indicadores" className="flex flex-wrap gap-1 rounded-xl border border-app-line bg-app-surface p-1">
            {dashboardPeriods.map((period) => (
              <Link key={period} href={`/admin?periodo=${period}`} prefetch={false}
                aria-current={days === period ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold ${days === period ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted"}`}>
                {period} dias
              </Link>
            ))}
          </nav>
        )}
      />
      <p className="text-xs leading-5 text-app-ink-muted">
        {calendarDate.format(metrics.start)} a {calendarDate.format(yesterday)} · Período anterior de {calendarDate.format(metrics.previousStart)} a {calendarDate.format(previousEnd)} · Horário de Brasília
      </p>

      <section aria-label="Indicadores do negócio" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        <Metric title="Receita bruta" value={formatBrl(current.finance.gross)} icon={<Wallet aria-hidden="true" className={commonIcon} />}>
          <Compared value={change(current.finance.gross, previous.finance.gross)} />
          <p>{number.format(current.finance.approvals)} cobranças reconhecidas</p>
        </Metric>
        <Metric title="Novos organizadores" value={number.format(current.organizations)} icon={<UsersRound aria-hidden="true" className={commonIcon} />}>
          <Compared value={change(current.organizations, previous.organizations)} />
        </Metric>
        <Metric title="Assinaturas vigentes" value={number.format(metrics.activeSubscriptions)} icon={<Star aria-hidden="true" className={commonIcon} />}>
          Posição atual · Mercado Pago em produção
        </Metric>
        <Metric title="Convites publicados" value={number.format(current.published)} icon={<Mail aria-hidden="true" className={commonIcon} />}>
          <Compared value={change(current.published, previous.published)} />
          <p>{number.format(metrics.activeEvents)} vigentes hoje, incluindo publicações legadas</p>
        </Metric>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <MonthChart id="revenue-chart" title="Receita bruta mensal" detail="Últimos seis meses, até ontem."
          series={metrics.revenueByMonth} format={formatBrl} variant="area" />
        <CreditChart rows={metrics.distribution} />
        <MonthChart id="organizations-chart" title="Evolução dos cadastros" detail="Novos organizadores por mês, até ontem."
          series={metrics.organizationsByMonth} format={(value) => number.format(value)} />
        <section aria-labelledby="quick-summary" className="rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
          <h2 id="quick-summary" className="font-heading text-lg font-semibold">Resumo rápido</h2>
          <dl className="mt-3 divide-y divide-app-line text-sm">
            {[
              ["Convites ativos", number.format(metrics.activeEvents)],
              ["Créditos vendidos", number.format(current.finance.sold)],
              ["Créditos consumidos", number.format(current.consumption)],
              ["Conversão de novos organizadores", currentConversion === null ? "Sem cadastros" : percent.format(currentConversion)],
              ["Receita após estornos", current.finance.unverified ? "Indisponível" : formatBrl(adjustedRevenue)],
              ["Recebimentos manuais", formatBrl(metrics.manual.cents)],
            ].map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 py-2.5"><dt className="text-app-ink-muted">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <Link href="/admin/pagamentos" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-app-brand-ink hover:underline">Consultar pagamentos</Link>
        </section>
      </div>

      <details className="rounded-xl border border-app-line bg-app-surface p-4 text-sm text-app-ink-muted shadow-app-sm sm:p-5">
        <summary className="w-fit cursor-pointer font-semibold text-app-ink">Mais indicadores do período</summary>
        <section aria-label="Mais indicadores" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title="Receita após estornos" value={current.finance.unverified ? "Indisponível" : formatBrl(adjustedRevenue)} icon={<CreditCard aria-hidden="true" className={commonIcon} />}>
          {current.finance.unverified ? <p>{number.format(current.finance.unverified)} cobranças sem conciliação verificável</p> :
            <>
              {previous.finance.unverified ? <p>Conciliação anterior incompleta</p> : <Compared value={change(adjustedRevenue, previousAdjusted)} />}
              <p>{formatBrl(current.finance.refunds)} em estornos acumulados</p>
            </>}
          {current.finance.pending > 0 && <p>{number.format(current.finance.pending)} cobranças em mediação</p>}
        </Metric>
        <Metric title="Créditos vendidos" value={number.format(current.finance.sold)} icon={<Package aria-hidden="true" className={commonIcon} />}>
          <Compared value={change(current.finance.sold, previous.finance.sold)} />
          <p>Créditos dos pacotes aprovados na compra</p>
        </Metric>
        <Metric title="Créditos consumidos" value={number.format(current.consumption)} icon={<Package aria-hidden="true" className={commonIcon} />}>
          <Compared value={change(current.consumption, previous.consumption)} />
          <p>Débitos de publicações avulsas em produção</p>
        </Metric>
        <Metric title="Conversão de novos organizadores" value={currentConversion === null ? "Sem cadastros" : percent.format(currentConversion)} icon={<UsersRound aria-hidden="true" className={commonIcon} />}>
          {currentConversion !== null && <Compared value={conversionChange} unit=" p.p." />}
          <p>{number.format(current.converted)} de {number.format(current.organizations)} com compra aprovada no período do cadastro</p>
        </Metric>
        </section>
      </details>

      <details className="rounded-xl border border-app-line bg-app-surface p-4 text-sm text-app-ink-muted shadow-app-sm sm:p-5">
        <summary className="w-fit cursor-pointer font-semibold text-app-ink">Como os indicadores são calculados</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>A receita bruta soma uma aprovação reconhecida por cobrança do Mercado Pago em produção. Recebimentos manuais e pagamentos duplicados em revisão ficam fora da série.</li>
          <li>A receita após estornos atribui estornos e chargebacks confirmados ao período da aprovação original. A medição é atualizada com a conciliação mais recente e antecede taxas, impostos e perdas de disputas ainda abertas.</li>
          <li>A conversão conta organizações cadastradas e com ao menos uma compra aprovada dentro do mesmo intervalo. Cada organização consta uma vez, inclusive se tiver comprado mais de um pacote ou assinatura.</li>
          <li>As ativações contam cada convite uma vez por período no histórico de produção. Os convites vigentes e as assinaturas refletem a posição atual.</li>
        </ul>
      </details>
    </main>
  );
}
