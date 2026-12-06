import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { isSellerOwner, marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketSellerDB from "@/models/TicketSellerDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketMarketplaceConnect from "@/components/organizer/ticket-marketplace-connect";
import { PageSpinner } from "@/components/ui/page-spinner";
async function Content() {
  if (process.env.TICKETING_EXPERIMENTAL !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await isSellerOwner(scope)) notFound();
  const settings = marketplaceSettings();
  const seller = await TicketSellerDB.findOne({ organizationId: scope.organizationId, mode: "test" }).select("collectorId expiresAt").lean();
  const orders = await EventTicketOrderDB.aggregate<{ _id: string; count: number; gross: number; fee: number }>([{ $match: { organizationId: scope.organizationId, mode: "test" } }, { $group: { _id: "$status", count: { $sum: 1 }, gross: { $sum: "$grossCents" }, fee: { $sum: "$feeCents" } } }]);
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-7"><h1 className="font-heading text-2xl font-bold">Recebimentos de ingressos</h1>
    <p className="text-sm text-app-ink-muted">Integração exclusiva para testes. O Mercado Pago divide os valores entre a conta do vendedor e a plataforma. Nenhum dinheiro real será movimentado nesta versão.</p>
    <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Conta do vendedor</h2>
    <p>{seller ? (seller.expiresAt > new Date() ? "Conta de teste conectada" : "Autorização expirada") : "Conta não conectada"}</p>
    {settings ? <><p>Comissão de teste: {settings.feeBps / 100}%</p><TicketMarketplaceConnect /></> : <p>Integração de teste não configurada pelo administrador.</p>}</section><section className="space-y-2 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Resumo de pedidos de teste</h2>{orders.map((row: { _id: string; count: number; gross: number; fee: number }) => <p key={row._id} className="text-sm">{row._id}: {row.count} pedidos · bruto R$ {(row.gross / 100).toFixed(2)} · comissão R$ {(row.fee / 100).toFixed(2)}</p>)}<p className="text-xs text-app-ink-muted">Valores previstos, sem confirmação de liquidação ou taxas do provedor.</p></section>
  </main>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Carregando recebimentos" />}><Content /></Suspense>; }
