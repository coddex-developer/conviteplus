import { AppPage } from "@/components/ui/app-surfaces";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Metric } from "@/components/dashboard/admin-report-metric";
import { CreditCard, ShoppingBag, Wallet } from "lucide-react";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { getCommercialSales } from "@/lib/admin-commercial-sales";
import { activeSubscriptions } from "@/lib/admin-dashboard-metrics";
import { formatBrl } from "@/lib/billing-display";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

const number = new Intl.NumberFormat("pt-BR");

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

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando relatório financeiro" />}><FinancialReport /></Suspense>;
}

async function FinancialReport() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const [sales, subscriptions] = await Promise.all([getCommercialSales(), activeSubscriptions(new Date())]);
  const m = sales.summary;
  const commonIcon = "size-4.5";
  const avgTicket = m.count ? Math.round(m.gross / m.count) : 0;
  const month = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: DEFAULT_TIME_ZONE }).format(new Date());
  const saleDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: DEFAULT_TIME_ZONE });
  const labels: Record<string, string> = { monthly: "Assinaturas", package: "Compras avulsas", unknown: "Outras ofertas" };
  const statuses: Record<string, string> = { approved: "Aprovado", refunded: "Estornado", charged_back: "Chargeback", in_mediation: "Em disputa", unverified: "Em conciliação" };
  return (
    <AppPage as="main" className="mx-auto max-w-[100rem] space-y-5 p-4 sm:p-7">
      <PageHeader title="Relatório financeiro" description="Vendas de planos e créditos da plataforma." />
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
            <div className="flex justify-between gap-3 py-3"><dt>Assinaturas vigentes</dt><dd className="font-semibold">{number.format(subscriptions[0]?.count ?? 0)}</dd></div>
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
    </AppPage>
  );
}
