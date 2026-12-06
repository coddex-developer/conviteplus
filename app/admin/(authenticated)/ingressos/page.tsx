import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import dbConnect from "@/lib/mongodb";
import { hasValidAdminSession } from "@/lib/admin-auth";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketOrderHistory, { type OrderHistoryRow } from "@/components/ticket-order-history";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketPaymentObservationDB from "@/models/TicketPaymentObservationDB";
import { ticketFinancialSummary } from "@/lib/ticketing/financial-summary";
import TicketFinancialSummary from "@/components/ticket-financial-summary";

type Totals = { _id: null; events: number; enabled: number; capacity: number; allocated: number };
type Status = { _id: string; count: number };
type Row = { _id: unknown; eventId: unknown; capacity: number; allocated: number; enabled: boolean; registrationClosesAt: Date };
const number = new Intl.NumberFormat("pt-BR");
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
async function Content() {
  if (!await hasValidAdminSession()) redirect("/admin/entrar");
  await dbConnect();
  const [totals, status, recent] = await Promise.all([
    EventTicketConfigDB.aggregate<Totals>([{ $group: { _id: null, events: { $sum: 1 }, enabled: { $sum: { $cond: ["$enabled", 1, 0] } }, capacity: { $sum: "$capacity" }, allocated: { $sum: "$allocated" } } }]),
    EventTicketDB.aggregate<Status>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    EventTicketConfigDB.find().select("eventId capacity allocated enabled registrationClosesAt").sort({ updatedAt: -1 }).limit(50).lean<Row[]>(),
  ]);
  const paymentRows = await EventTicketOrderDB.aggregate<{ _id: string; count: number; gross: number; fees: number }>([{ $match: { mode: "test" } }, { $group: { _id: "$status", count: { $sum: 1 }, gross: { $sum: "$grossCents" }, fees: { $sum: "$feeCents" } } }]);
  const issues = await TicketPaymentObservationDB.find({ mode: "test", issue: { $ne: "none" } }).select("_id orderId issue grossCents refundedCents status").sort({ updatedAt: -1 }).limit(50).lean<{ _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }[]>();
  const financial = await ticketFinancialSummary();
  const history = await EventTicketOrderDB.find({ mode: "test" }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(50).lean<OrderHistoryRow[]>();
  const total = totals[0] ?? { events: 0, enabled: 0, capacity: 0, allocated: 0 };
  const count = (key: string) => status.find((item: Status) => item._id === key)?.count ?? 0;
  const cards = [["Eventos configurados", total.events], ["Configurações habilitadas", total.enabled], ["Capacidade cadastrada", total.capacity], ["Vagas alocadas", total.allocated], ["Ingressos válidos", count("issued")], ["Check-ins", count("used")], ["Cancelados", count("cancelled")]] as const;
  return <main className="premium-page mx-auto max-w-[100rem] space-y-5 p-4 sm:p-7">
    <PageHeader title="ConvitePlus Ingressos" description="Acompanhamento operacional de inscrições e entradas. Não inclui vendas de planos ou créditos." />
    <section className="rounded-xl border border-app-line bg-app-surface p-4">
      <h2 className="font-semibold">Estado do módulo: {process.env.TICKETING_EXPERIMENTAL === "true" ? "Experimental" : "Desativado"}</h2>
      <p className="text-sm text-app-ink-muted">Inscrições gratuitas dependem de ativação. Vendas e split disponíveis somente para testes, sem repasse real.</p>
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Pedidos marketplace · somente teste</h2><p className="text-sm text-app-ink-muted">Valores simulados; não somar ao faturamento real. Comissão contratada não equivale a repasse liquidado.</p>{paymentRows.map((row: { _id: string; count: number; gross: number; fees: number }) => <p key={row._id} className="text-sm">{row._id}: {row.count} pedidos · R$ {(row.gross / 100).toFixed(2)} · comissão prevista R$ {(row.fees / 100).toFixed(2)}</p>)}</section>
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Indicadores de ingressos">
      {cards.map(([label, value]) => <article key={label} className="rounded-xl border border-app-line bg-app-surface p-4"><h2 className="text-sm text-app-ink-muted">{label}</h2><p className="text-2xl font-bold tabular-nums">{number.format(value)}</p></article>)}
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-4">
      <h2 className="font-heading text-lg font-semibold">Configurações recentes</h2>
      <p className="text-sm text-app-ink-muted">Até 50 registros. Não são exibidos tokens de ingresso nem dados pessoais.</p>
      {!recent.length ? <p className="py-5 text-sm">Nenhuma configuração registrada.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-app-line"><th className="p-2">Evento</th><th className="p-2">Ocupação</th><th className="p-2">Encerramento</th><th className="p-2">Estado</th></tr></thead><tbody>{recent.map((row: Row) => <tr key={String(row._id)} className="border-b border-app-line"><td className="p-2"><Link className="text-app-brand-ink underline" href={`/admin/eventos/${String(row.eventId)}`}>{String(row.eventId)}</Link></td><td className="p-2 tabular-nums">{number.format(row.allocated)} / {number.format(row.capacity)}</td><td className="p-2 whitespace-nowrap">{date.format(row.registrationClosesAt)}</td><td className="p-2">{row.enabled ? "Habilitado" : "Desativado"}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Divergências financeiras registradas</h2><p className="text-sm text-app-ink-muted">Atenção: um pagamento adicional pode exigir devolução pelo Mercado Pago. Não indica repasse liquidado.</p>{!issues.length && <p className="text-sm">Nenhuma divergência registrada.</p>}{issues.map((issue: { _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }) => <div key={issue._id} className="break-words border-t border-app-line pt-2 text-sm"><strong>{issue.issue}</strong> · pedido {String(issue.orderId)} · pagamento {issue._id} · {issue.status} · R$ {(issue.grossCents / 100).toFixed(2)}</div>)}</section>
    <a href="/api/ticket-marketplace/export?role=admin" className="inline-flex min-h-11 items-center rounded-xl border px-4 font-semibold">Exportar financeiro CSV</a>
    <TicketFinancialSummary totals={financial} />
    <TicketOrderHistory rows={history} role="admin" canReconcile={Boolean(marketplaceSettings())} />
  </main>;
}
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando indicadores de ingressos" />}><Content /></Suspense>;
}
