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
import TicketFinancialSummary from "@/components/ticket-financial-summary";
async function Content() {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await isSellerOwner(scope)) notFound();
  const settings = (await marketplaceSettings());
  const isTest=ticketMarketplaceMode()!=="production";
  const commission=settings?await ticketCommissionRule(scope.organizationId,settings.feeBps).catch(()=>null):null;
  const seller = await TicketSellerDB.findOne({ organizationId: scope.organizationId, mode:ticketMarketplaceMode() }).select("collectorId expiresAt refreshedAt refreshNeedsReconnect refreshStartedAt").lean();
  const orders = await EventTicketOrderDB.aggregate<{ _id: string; count: number; gross: number; fee: number }>([{ $match: { organizationId: scope.organizationId, mode:ticketMarketplaceMode() } }, { $group: { _id: "$status", count: { $sum: 1 }, gross: { $sum: "$grossCents" }, fee: { $sum: "$feeCents" } } }]);
  const issues = await TicketPaymentObservationDB.find({ organizationId: scope.organizationId, mode:ticketMarketplaceMode(), issue: { $ne: "none" } }).select("_id orderId issue grossCents refundedCents status").sort({ updatedAt: -1 }).limit(50).lean<{ _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }[]>();
  const financial = await ticketFinancialSummary(scope.organizationId);
  const history = await EventTicketOrderDB.find({ organizationId: scope.organizationId, mode:ticketMarketplaceMode() }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(50).lean<OrderHistoryRow[]>();
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-7"><h1 className="font-heading text-2xl font-bold">Recebimentos de ingressos</h1>
    <p className="text-sm text-app-ink-muted">{isTest?"Ambiente de homologação; não movimenta dinheiro real.":"Ambiente de produção."} O Mercado Pago divide os valores entre vendedor e plataforma.</p>
    <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Conta do vendedor</h2>
    <p>{seller ? (seller.refreshNeedsReconnect ? "Reconecte a mesma conta: renovação pendente" : seller.expiresAt > new Date() ? isTest?"Conta de teste conectada":"Conta conectada" : "Autorização expirada; será renovada na próxima consulta se possível") : "Conta não conectada"}</p>
    {seller?.refreshedAt && <p className="text-xs">Última renovação: {new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(seller.refreshedAt)}</p>}
    {settings&&commission ? <><p>Comissão{isTest?" de teste":""}: {commission.bps / 100}%{commission.minimumPerPaidTicketCents>0?` · mínimo de R$ ${(commission.minimumPerPaidTicketCents/100).toFixed(2)} por ingresso pago`:""}</p><TicketMarketplaceConnect mode={settings.mode}/></> : <p>Integração não configurada pelo administrador.</p>}</section><section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Resumo de pedidos{isTest?" de teste":""}</h2>{orders.map((row: { _id: string; count: number; gross: number; fee: number }) => <p key={row._id} className="text-sm">{row._id}: {row.count} pedidos · bruto R$ {(row.gross / 100).toFixed(2)} · comissão R$ {(row.fee / 100).toFixed(2)}</p>)}<p className="text-xs text-app-ink-muted">Valores previstos, sem confirmação de liquidação ou taxas do provedor.</p></section>
    <section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Divergências financeiras registradas</h2><p className="text-sm text-app-ink-muted">Atenção: um pagamento adicional pode exigir devolução pelo Mercado Pago. Não indica repasse liquidado.</p>{!issues.length && <p className="text-sm">Nenhuma divergência registrada.</p>}{issues.map((issue: { _id: string; orderId: unknown; issue: string; grossCents: number; refundedCents: number; status: string }) => <div key={issue._id} className="break-words border-t border-app-line pt-2 text-sm"><strong>{issue.issue}</strong> · pedido {String(issue.orderId)} · pagamento {issue._id} · {issue.status} · R$ {(issue.grossCents / 100).toFixed(2)}</div>)}</section>
    <a href="/api/ticket-marketplace/export?role=organizer" className="inline-flex min-h-11 items-center rounded-xl border px-4 font-semibold">Exportar financeiro CSV</a>
    <TicketFinancialSummary totals={financial} />
    <TicketOrderHistory rows={history} role="organizer" canReconcile={Boolean((await marketplaceSettings()))} />
  </main>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Carregando recebimentos" />}><Content /></Suspense>; }
