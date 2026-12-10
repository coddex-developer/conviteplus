import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { isSellerOwner, marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketSellerDB from "@/models/TicketSellerDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketMarketplaceConnect from "@/components/organizer/ticket-marketplace-connect";
import {ticketCommissionRule} from "@/lib/ticketing/commission-policy";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketOrderHistory, { type OrderHistoryRow } from "@/components/ticket-order-history";
import TicketPaymentObservationDB from "@/models/TicketPaymentObservationDB";
import { ticketFinancialSummary } from "@/lib/ticketing/financial-summary";
import { OrganizerFinancialOverview } from "@/components/organizer/organizer-financial-overview";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { ControlInput, ControlSelect } from "@/components/ui/controls";
import { Button, buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import { formatBrl } from "@/lib/billing-display";
import { requestTimeMs } from "@/lib/server-request-time";

const orderLabels: Record<string, string> = { pending: "Aguardando pagamento", approved: "Aprovado", expired: "Expirado", cancelled: "Cancelado", refunded: "Reembolsado", charged_back: "Contestação", in_mediation: "Em mediação", rejected: "Recusado" };
const issueLabels: Record<string, string> = { amount_mismatch: "Valor divergente", additional_payment: "Pagamento adicional", late_approval: "Aprovação após o prazo", partial_refund: "Reembolso parcial", unavailable_event: "Evento indisponível", missing_reservation: "Reserva não localizada", state_conflict: "Atualizações divergentes", released_reservation_payment: "Pagamento de reserva já liberada" };
type Props = { searchParams: Promise<{ estado?: string; antes?: string; pedido?: string }> };
async function Content({ searchParams }: Props) {
  const raw = await searchParams;
  const status = typeof raw.estado === "string" && Object.hasOwn(orderLabels, raw.estado) ? raw.estado : "";
  const before = typeof raw.antes === "string" && /^[a-f0-9]{24}$/i.test(raw.antes) ? raw.antes : undefined;
  const orderId = typeof raw.pedido === "string" && /^[a-f0-9]{24}$/i.test(raw.pedido) ? raw.pedido : "";
  const href = (cursor?: string) => { const params = new URLSearchParams(); if (status) params.set("estado", status); if (orderId) params.set("pedido", orderId); if (cursor) params.set("antes", cursor); return "/organizador/ingressos/recebimentos" + (params.size ? "?" + params.toString() : ""); };
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await isSellerOwner(scope)) notFound();
  const settings = (await marketplaceSettings());
  const isTest=ticketMarketplaceMode()!=="production";
  const commission=settings?await ticketCommissionRule(scope.organizationId,settings.feeBps).catch(()=>null):null;
  const seller = await TicketSellerDB.findOne({ organizationId: scope.organizationId, mode:ticketMarketplaceMode() }).select("collectorId expiresAt refreshedAt refreshNeedsReconnect refreshStartedAt").lean();
  const issues = await TicketPaymentObservationDB.find({ organizationId: scope.organizationId, mode:ticketMarketplaceMode(), issue: { $ne: "none" } }).select("_id orderId issue grossCents refundedCents status").sort({ updatedAt: -1 }).limit(50).lean<{ _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }[]>();
  const financial = await ticketFinancialSummary(scope.organizationId);
  const historyRows = await EventTicketOrderDB.find({ organizationId: scope.organizationId, mode:ticketMarketplaceMode(), ...(status ? { status } : {}), ...(orderId ? { _id: orderId } : before ? { _id: { $lt: before } } : {}) }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(26).lean<OrderHistoryRow[]>();
  const history = historyRows.slice(0, 25), now = await requestTimeMs();
  return <AppPage as="section" className="space-y-6">
    <PageHeader eyebrow="Vendas de ingressos" title="Recebimentos de ingressos" description="Acompanhe exclusivamente as vendas dos seus ingressos, valores líquidos, pedidos e a conta que recebe os pagamentos." actions={<a href="/api/ticket-marketplace/export?role=organizer" className={buttonVariants({ variant: "outline" })}>Exportar financeiro CSV</a>} />
    <OrganizerFinancialOverview totals={financial} testMode={isTest} />
    {issues.length > 0 && <AppSurface className="space-y-3 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">Divergências que precisam de acompanhamento</h2><p className="text-sm text-app-ink-muted">Até 50 ocorrências recentes. Consulte o pedido para acompanhar a conciliação. Um pagamento adicional pode precisar de devolução pelo Mercado Pago.</p><ul className="divide-y divide-app-line">{issues.map(issue => <li key={issue._id} className="py-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{issueLabels[issue.issue] ?? "Conferência necessária"}</strong><span className="text-sm tabular-nums">{formatBrl(issue.grossCents)}</span></div><Link href={`/organizador/ingressos/recebimentos?pedido=${String(issue.orderId)}`} className="mt-1 inline-block break-all text-sm text-app-brand-ink underline">Ver pedido {String(issue.orderId)}</Link></li>)}</ul></AppSurface>}
    <section className="space-y-4" aria-labelledby="orders-heading"><h2 id="orders-heading" className="font-heading text-xl font-semibold">Pedidos e atualizações</h2>
      <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" role="search" aria-label="Filtrar pedidos de ingressos"><label className="grid gap-1.5 text-sm font-medium">Estado do pedido<ControlSelect name="estado" defaultValue={status}><option value="">Todos os estados</option>{Object.entries(orderLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</ControlSelect></label><label className="grid gap-1.5 text-sm font-medium">Referência do pedido<ControlInput name="pedido" defaultValue={orderId} maxLength={24} pattern="[a-fA-F0-9]{24}" placeholder="Referência de 24 caracteres" /></label><Button type="submit">Filtrar</Button></form>
      {(status || orderId) && <Link href="/organizador/ingressos/recebimentos" className="text-sm text-app-brand-ink underline">Limpar filtros</Link>}
      <TicketOrderHistory rows={history} role="organizer" canReconcile={Boolean(settings)} />
      {(before || historyRows.length > 25) && <nav aria-label="Paginação dos pedidos" className="flex flex-wrap gap-3">{before && <Link href={href()} className={buttonVariants({ variant: "outline" })}>Mais recentes</Link>}{historyRows.length > 25 && <Link href={href(String(history.at(-1)!._id))} className={buttonVariants({ variant: "outline" })}>Pedidos anteriores</Link>}</nav>}
    </section>
    <AppSurface className="space-y-3 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">Conta que recebe as vendas</h2>
      <p className="text-sm">{seller ? (seller.refreshNeedsReconnect ? "A conexão precisa ser renovada. Reconecte a mesma conta do Mercado Pago." : seller.expiresAt.getTime() > now ? isTest ? "Conta de teste conectada." : "Conta conectada." : "A autorização expirou e será renovada na próxima consulta, quando possível.") : "Conecte a conta do vendedor para habilitar recebimentos conforme a configuração da plataforma."}</p>
      {seller?.refreshedAt && <p className="text-xs text-app-ink-muted">Última renovação: {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(seller.refreshedAt)}</p>}
      {settings && commission ? <><p className="text-sm">Comissão contratada{isTest ? " de teste" : ""}: {(commission.bps / 100).toLocaleString("pt-BR")}%{commission.minimumPerPaidTicketCents > 0 ? ` · mínimo de ${formatBrl(commission.minimumPerPaidTicketCents)} por ingresso pago` : ""}.</p><TicketMarketplaceConnect mode={settings.mode} /></> : <p className="text-sm text-app-ink-muted">A integração ainda depende de configuração da plataforma.</p>}
    </AppSurface>
    <p className="text-xs text-app-ink-muted">Esta área reúne vendas de ingressos. Suas compras de planos e créditos ficam em <Link href="/organizador/assinatura/pagamentos" className="text-app-brand-ink underline">Minhas compras</Link>.</p>
  </AppPage>;
}
export default function Page(props: Props) { return <Suspense fallback={<PageSpinner label="Carregando recebimentos" />}><Content {...props} /></Suspense>; }
