import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { AppPage } from "@/components/ui/app-surfaces";
import { requestTimeMs } from "@/lib/server-request-time";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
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
import TicketWorkerHealthDB from "@/models/TicketWorkerHealthDB";
import TicketMailDB from "@/models/TicketMailDB";
import {workerHealthStatus} from "@/lib/ticketing/worker-health";
import {ticketMailEnabled} from "@/lib/ticketing/notices";
import AuditLogDB from "@/models/AuditLogDB";
import {autoRefundsEnabled} from "@/lib/ticketing/event-cancellation";

type Totals = { _id: null; events: number; enabled: number; capacity: number; allocated: number };
type Status = { _id: string; count: number };
type Row = { _id: unknown; eventId: unknown; capacity: number; allocated: number; enabled: boolean; registrationClosesAt: Date };
const number = new Intl.NumberFormat("pt-BR");
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
type Props = { searchParams: Promise<{ fila?: string; status?: string; busca?: string; antes?: string }> };
async function Content({ searchParams }: Props) {
  if (!await hasValidAdminSession()) redirect("/admin/entrar");
  const query = await searchParams;
  const queue = ["reembolsos", "revisao", "vencidos"].includes(query.fila ?? "") ? query.fila! : "";
  const statuses = ["creating", "pending", "approved", "review", "refunded", "charged_back", "in_mediation", "expired"];
  const selectedStatus = statuses.includes(query.status ?? "") ? query.status! : "";
  const search = typeof query.busca === "string" ? query.busca.trim().slice(0,100) : "";
  const before = /^[a-f0-9]{24}$/i.test(query.antes ?? "") ? query.antes : undefined;
  const params = new URLSearchParams({ ...(queue ? { fila: queue } : {}), ...(selectedStatus ? { status: selectedStatus } : {}), ...(search ? { busca: search } : {}) });
  const historyHref = "/admin/ingressos" + (params.size ? "?" + params : "");
  await dbConnect();
  const now = await requestTimeMs();
  const isTest=ticketMarketplaceMode()!=="production";
  const [totals, status, recent] = await Promise.all([
    EventTicketConfigDB.aggregate<Totals>([{ $group: { _id: null, events: { $sum: 1 }, enabled: { $sum: { $cond: ["$enabled", 1, 0] } }, capacity: { $sum: "$capacity" }, allocated: { $sum: "$allocated" } } }]),
    EventTicketDB.aggregate<Status>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    EventTicketConfigDB.find().select("eventId capacity allocated enabled registrationClosesAt").sort({ updatedAt: -1 }).limit(50).lean<Row[]>(),
  ]);
  const paymentRows = await EventTicketOrderDB.aggregate<{ _id: string; count: number; gross: number; fees: number }>([{ $match: { mode:ticketMarketplaceMode() } }, { $group: { _id: "$status", count: { $sum: 1 }, gross: { $sum: "$grossCents" }, fees: { $sum: "$feeCents" } } }]);
  const issues = await TicketPaymentObservationDB.find({ mode:ticketMarketplaceMode(), issue: { $ne: "none" } }).select("_id orderId issue grossCents refundedCents status").sort({ updatedAt: -1 }).limit(50).lean<{ _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }[]>();
  const [workers,expiredReservations,manualReview,refundQueue,mailQueue,mailUncertain] = await Promise.all([
    TicketWorkerHealthDB.find().select("_id lastRunAt lastSuccessAt lastOutcome").lean<{_id:string;lastRunAt:Date;lastSuccessAt?:Date;lastOutcome:string}[]>(),
    EventTicketOrderDB.countDocuments({mode:ticketMarketplaceMode(),status:{$in:["creating","pending","review"]},reservationReleasedAt:null,expiresAt:{$lte:new Date()}}),
    EventTicketOrderDB.countDocuments({mode:ticketMarketplaceMode(),financialReview:true}),
    EventTicketOrderDB.countDocuments({mode:ticketMarketplaceMode(),refundState:"requested"}),
    TicketMailDB.countDocuments({status:{$in:["queued","processing"]}}),
    TicketMailDB.countDocuments({status:"uncertain"}),
  ]);
  const workerRows=[{id:"marketplace",label:"Conciliação e reservas",enabled:Boolean((await marketplaceSettings()))},{id:"waitlist",label:"Lista de espera e ofertas",enabled:(await ticketValue("TICKETING_EXPERIMENTAL"))==="true"},{id:"notices",label:"Notificações",enabled:(await ticketMailEnabled())},{id:"refunds",label:"Reembolso coletivo",enabled:(await autoRefundsEnabled())}];
  const suspicious=await AuditLogDB.aggregate<{_id:unknown;count:number}>([{$match:{action:"ticket.gate.denied",createdAt:{$gte:new Date(now-3600000)}}},{$group:{_id:"$resourceId",count:{$sum:1}}},{$match:{count:{$gte:5}}},{$sort:{count:-1}},{$limit:20}]);
  const financial = await ticketFinancialSummary();
  const days=await EventTicketOrderDB.aggregate<{_id:string;gross:number;commission:number;count:number}>([{$match:{mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},approvedAt:{$gte:new Date(now-30*86400000)}}},{$group:{_id:{$dateToString:{format:"%Y-%m-%d",date:"$approvedAt",timezone:"America/Sao_Paulo"}},gross:{$sum:"$grossCents"},commission:{$sum:"$feeCents"},count:{$sum:1}}},{$sort:{_id:1}}]);
  const peak=Math.max(1,...days.map(row=>row.gross));
  const brl=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
  const historyRows = await EventTicketOrderDB.find({ mode:ticketMarketplaceMode(), ...(queue === "reembolsos" ? { refundState: "requested" } : queue === "revisao" ? { financialReview: true } : queue === "vencidos" ? { status: { $in: ["creating", "pending", "review"] }, reservationReleasedAt: null, expiresAt: { $lte: new Date(now) } } : {}), ...(selectedStatus ? { $and: [{ status: selectedStatus }] } : {}), ...(search ? { _id: /^[a-f0-9]{24}$/i.test(search) ? search : null } : before ? { _id: { $lt: before } } : {}) }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(51).maxTimeMS(5000).lean<OrderHistoryRow[]>();
  const history = historyRows.slice(0, 50);
  const total = totals[0] ?? { events: 0, enabled: 0, capacity: 0, allocated: 0 };
  const count = (key: string) => status.find((item: Status) => item._id === key)?.count ?? 0;
  const cards = [["Eventos configurados", total.events], ["Configurações habilitadas", total.enabled], ["Capacidade cadastrada", total.capacity], ["Vagas alocadas", total.allocated], ["Ingressos válidos", count("issued")], ["Check-ins", count("used")], ["Cancelados", count("cancelled")]] as const;
  return <AppPage as="main" className="mx-auto max-w-[100rem] space-y-5 p-4 sm:p-7">
    <PageHeader title="ConvitePlus Ingressos" description="Acompanhamento operacional de inscrições e entradas. Não inclui vendas de planos ou créditos." />
    <section className="rounded-xl border border-app-line bg-app-surface p-4">
      <h2 className="font-semibold">Estado do módulo: {(await ticketValue("TICKETING_EXPERIMENTAL")) === "true" ? "Experimental" : "Desativado"}</h2>
      <p className="text-sm text-app-ink-muted">{isTest?"Ambiente de teste, sem repasse real.":"Ambiente de produção; abertura de vendas depende das configurações de segurança."}</p>
    </section>
    <nav aria-label="Seções de ingressos" className="flex flex-wrap gap-4 text-sm font-semibold text-app-brand-ink"><Link className="inline-flex min-h-11 items-center underline" href="#pedidos">Pedidos e reembolsos</Link><Link className="inline-flex min-h-11 items-center underline" href="#operacao">Filas e rotinas</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/configuracoes/ingressos">Configurações</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/pendencias">Todas as pendências</Link></nav>
    <section id="operacao" className="scroll-mt-24 space-y-3 rounded-xl border border-app-line bg-app-surface p-4">
      <h2 className="font-semibold">Saúde operacional · {isTest?"homologação":"produção"}</h2>
      <p className="text-sm text-app-ink-muted">Últimas execuções registradas pelos workers autenticados. Não comprovam liquidação financeira.</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{workerRows.map(row=>{const data=workers.find(w=>w._id===row.id);return <article key={row.id} className="rounded-xl border border-app-line p-3"><h3 className="font-medium">{row.label}</h3><p className="text-sm">{workerHealthStatus(row.enabled,data?.lastRunAt,data?.lastSuccessAt,data?.lastOutcome)}</p>{data?.lastRunAt&&<p className="text-xs text-app-ink-muted">Última execução: {date.format(data.lastRunAt)}</p>}{row.id==="waitlist"&&<p className="mt-2 text-xs text-app-ink-muted">Ofertas e expiração continuam pelo agendador, mesmo com os e-mails desligados.</p>}</article>;})}</div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">{([["Reservas vencidas retidas",expiredReservations],["Pedidos em revisão",manualReview],["Reembolsos solicitados",refundQueue],["E-mails na fila",mailQueue],["E-mails com entrega incerta",mailUncertain]] as const).map(([label,value])=><div key={label} className="rounded-xl border border-app-line p-3"><p className="text-xs text-app-ink-muted">{label}</p><p className="text-xl font-bold tabular-nums">{number.format(value)}</p></div>)}</div>
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Pedidos marketplace · {isTest?"teste":"produção"}</h2><p className="text-sm text-app-ink-muted">{isTest?"Valores simulados; não somar ao faturamento real. ":""}Comissão contratada não equivale a repasse liquidado.</p>{paymentRows.map((row: { _id: string; count: number; gross: number; fees: number }) => <p key={row._id} className="text-sm">{row._id}: {row.count} pedidos · R$ {(row.gross / 100).toFixed(2)} · comissão prevista R$ {(row.fees / 100).toFixed(2)}</p>)}</section>
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Indicadores de ingressos">
      {cards.map(([label, value]) => <article key={label} className="rounded-xl border border-app-line bg-app-surface p-4"><h2 className="text-sm text-app-ink-muted">{label}</h2><p className="text-2xl font-bold tabular-nums">{number.format(value)}</p></article>)}
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-4">
      <h2 className="font-heading text-lg font-semibold">Configurações recentes</h2>
      <p className="text-sm text-app-ink-muted">Até 50 registros. Não são exibidos tokens de ingresso nem dados pessoais.</p>
      {!recent.length ? <p className="py-5 text-sm">Nenhuma configuração registrada.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-app-line"><th className="p-2">Evento</th><th className="p-2">Ocupação</th><th className="p-2">Encerramento</th><th className="p-2">Estado</th></tr></thead><tbody>{recent.map((row: Row) => <tr key={String(row._id)} className="border-b border-app-line"><td className="p-2"><Link className="text-app-brand-ink underline" href={`/admin/eventos/${String(row.eventId)}`}>{String(row.eventId)}</Link></td><td className="p-2 tabular-nums">{number.format(row.allocated)} / {number.format(row.capacity)}</td><td className="p-2 whitespace-nowrap">{date.format(row.registrationClosesAt)}</td><td className="p-2">{row.enabled ? "Habilitado" : "Desativado"}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Alertas de portaria</h2><p className="text-sm">Cinco ou mais recusas registradas na última hora. São sinais para revisão, não prova de fraude. Registros limitados por operador, sem QR Codes ou dados de pagamento.</p>{suspicious.length?suspicious.map(row=><p key={String(row._id)} className="text-sm"><Link href={"/admin/eventos/"+String(row._id)} className="underline">Evento {String(row._id)}</Link> · {row.count} recusas</p>):<p className="text-sm">Nenhum alerta recente.</p>}</section>
    <section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Divergências financeiras registradas</h2><p className="text-sm text-app-ink-muted">Atenção: um pagamento adicional pode exigir devolução pelo Mercado Pago. Não indica repasse liquidado.</p>{!issues.length && <p className="text-sm">Nenhuma divergência registrada.</p>}{issues.map((issue: { _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }) => <div key={issue._id} className="break-words border-t border-app-line pt-2 text-sm"><strong>{issue.issue}</strong> · pedido {String(issue.orderId)} · pagamento {issue._id} · {issue.status} · R$ {(issue.grossCents / 100).toFixed(2)}</div>)}</section>
    <a href="/api/ticket-marketplace/export?role=admin" className="inline-flex min-h-11 items-center rounded-xl border px-4 font-semibold">Exportar financeiro CSV</a>
    <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Vendas aprovadas nos últimos 30 dias</h2><p className="text-sm">Volume bruto dos organizadores e comissão contratada são indicadores diferentes. A comissão não comprova liquidação.</p>{days.length?days.map(d=><div key={d._id} className="space-y-1"><p className="text-sm">{d._id} · {d.count} pedidos · bruto {brl(d.gross)} · comissão {brl(d.commission)}</p><div className="h-3 overflow-hidden rounded-full bg-app-surface-muted" aria-hidden="true"><div className="h-full bg-app-brand" style={{width:100*d.gross/peak+"%"}}/></div></div>):<p>Nenhum pedido aprovado neste período.</p>}<Link href="/admin/webhooks" className="underline">Consultar webhooks do Marketplace</Link></section>
    <TicketFinancialSummary totals={financial} />
    <section id="pedidos" className="scroll-mt-24 space-y-3">
      <h2 className="font-heading text-xl font-semibold">Pedidos e reembolsos</h2>
      <AdminSearchFilters key={historyHref} action="/admin/ingressos" query={search} placeholder="ID completo do pedido" filters={[
        { name: "fila", label: "Fila", value: queue, options: [{value:"reembolsos",label:"Reembolsos solicitados"},{value:"revisao",label:"Revisão financeira"},{value:"vencidos",label:"Reservas vencidas retidas"}] },
        { name: "status", label: "Estado do pedido", value: selectedStatus, options: [{value:"creating",label:"Em criação"},{value:"pending",label:"Aguardando pagamento"},{value:"approved",label:"Aprovado"},{value:"review",label:"Em revisão"},{value:"refunded",label:"Reembolsado"},{value:"charged_back",label:"Contestado"},{value:"in_mediation",label:"Em mediação"},{value:"expired",label:"Expirado"}] },
      ]} />
      {search && !/^[a-f0-9]{24}$/i.test(search) && <p role="status" className="text-sm text-app-warning-ink">Informe os 24 caracteres do identificador do pedido.</p>}
      <TicketOrderHistory rows={history} role="admin" canReconcile={Boolean((await marketplaceSettings()))} />
      <nav aria-label="Paginação dos pedidos" className="flex flex-wrap justify-between gap-3 text-sm font-semibold text-app-brand-ink">{before && <Link className="inline-flex min-h-11 items-center underline" href={historyHref + "#pedidos"}>Pedidos mais recentes</Link>}{historyRows.length > 50 && <Link className="inline-flex min-h-11 items-center underline" href={historyHref + (params.size ? "&" : "?") + "antes=" + String(history[history.length - 1]._id) + "#pedidos"}>Pedidos anteriores</Link>}</nav>
    </section>
  </AppPage>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando indicadores de ingressos" />}><Content {...props} /></Suspense>;
}
