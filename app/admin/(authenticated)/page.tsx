import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import OrganizationDB from "@/models/OrganizationDB";
import EventDB from "@/models/EventDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function DashboardPage() {
  return <Suspense fallback={<PageSpinner label="Carregando indicadores" />}><ExecutiveOverview /></Suspense>;
}

async function ExecutiveOverview() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  await dbConnect();
  const now = new Date();
  const start = new Date(now.getTime() - 30 * 86400000);
  const [organizations, events, newOrganizations, orders, approved, revenue] = await Promise.all([
    OrganizationDB.countDocuments({}),
    EventDB.countDocuments({}),
    OrganizationDB.countDocuments({ createdAt: { $gte: start, $lte: now } }),
    CheckoutOrderDB.countDocuments({ mode: "production", createdAt: { $gte: start, $lte: now } }),
    CheckoutOrderDB.countDocuments({ mode: "production", createdAt: { $gte: start, $lte: now }, paymentState: "approved" }),
    BillingLedgerDB.aggregate<{ _id: string; cents: number }>([
      { $match: { mode: "production", kind: "charge_approved", createdAt: { $gte: start, $lte: now } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "America/Sao_Paulo" } }, cents: { $sum: "$amountCents" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
  const total = revenue.reduce((sum, day) => sum + day.cents, 0);
  const max = Math.max(1, ...revenue.map(day => day.cents));
  const metrics = [
    { label: "Receita bruta registrada", value: money(total), detail: "Últimos 30 dias · antes de estornos" },
    { label: "Organizações cadastradas", value: organizations, detail: `+${newOrganizations} nos últimos 30 dias` },
    { label: "Eventos registrados", value: events, detail: "Total na base" },
    { label: "Pedidos aprovados", value: approved, detail: `De ${orders} pedidos criados nos últimos 30 dias` },
  ];
  return <main className="premium-page space-y-6 p-4 sm:p-7">
    <header><p className="text-sm text-app-ink-muted">Gestão empresarial</p><h1 className="text-2xl font-bold sm:text-3xl">Visão geral</h1><p className="text-sm text-app-ink-muted">Acompanhe os indicadores do ConvitePlus.</p></header>
    <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(metric => <article key={metric.label} className="rounded-app-lg border border-app-line bg-app-surface p-5"><h2 className="text-sm text-app-ink-muted">{metric.label}</h2><p className="mt-3 text-2xl font-bold tabular-nums">{metric.value}</p><p className="mt-2 text-xs text-app-ink-muted">{metric.detail}</p></article>)}
    </section>
    <section className="rounded-app-lg border border-app-line bg-app-surface p-5">
      <h2 className="font-semibold">Receita bruta por dia</h2><p className="text-sm text-app-ink-muted">Últimos 30 dias · lançamentos aprovados em produção</p>
      {revenue.length === 0 ? <p className="py-10 text-sm text-app-ink-muted">Nenhum lançamento aprovado no período.</p> : <div className="mt-5 space-y-3">{revenue.map(day => <div key={day._id} className="grid grid-cols-[5rem_1fr_7rem] items-center gap-2 text-xs"><span>{day._id.slice(8)}/{day._id.slice(5,7)}</span><div className="h-4 rounded bg-app-line"><div className="h-full rounded bg-violet-500" style={{width: `${Math.max(0, day.cents / max * 100)}%`}} /></div><span className="text-right tabular-nums">{money(day.cents)}</span></div>)}</div>}
    </section>
    <section className="grid gap-3 sm:grid-cols-3">{[{href:"/admin/eventos",label:"Gerenciar eventos"},{href:"/admin/pagamentos",label:"Consultar pagamentos"},{href:"/admin/organizadores",label:"Gerenciar organizadores"}].map(item => <Link key={item.href} href={item.href} className="rounded-app-lg border border-app-line bg-app-surface p-4 font-medium hover:underline">{item.label}</Link>)}</section>
  </main>;
}
