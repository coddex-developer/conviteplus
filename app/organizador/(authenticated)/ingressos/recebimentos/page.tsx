import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { isSellerOwner, marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketSellerDB from "@/models/TicketSellerDB";
import TicketMarketplaceConnect from "@/components/organizer/ticket-marketplace-connect";
import { PageSpinner } from "@/components/ui/page-spinner";
async function Content() {
  if (process.env.TICKETING_EXPERIMENTAL !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await isSellerOwner(scope)) notFound();
  const settings = marketplaceSettings();
  const seller = await TicketSellerDB.findOne({ organizationId: scope.organizationId, mode: "test" }).select("collectorId expiresAt").lean();
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-7"><h1 className="font-heading text-2xl font-bold">Recebimentos de ingressos</h1>
    <p className="text-sm text-app-ink-muted">Integração exclusiva para testes. O Mercado Pago divide os valores entre a conta do vendedor e a plataforma. Nenhum dinheiro real será movimentado nesta versão.</p>
    <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Conta do vendedor</h2>
    <p>{seller ? (seller.expiresAt > new Date() ? "Conta de teste conectada" : "Autorização expirada") : "Conta não conectada"}</p>
    {settings ? <><p>Comissão de teste: {settings.feeBps / 100}%</p><TicketMarketplaceConnect /></> : <p>Integração de teste não configurada pelo administrador.</p>}</section>
  </main>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Carregando recebimentos" />}><Content /></Suspense>; }
