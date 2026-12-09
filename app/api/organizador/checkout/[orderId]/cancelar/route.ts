import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { mercadoPagoRequest } from "@/lib/mercado-pago";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import { recurringAgreement } from "@/lib/mercado-pago-reconciliation";
import CheckoutOrderDB, { type CheckoutOrder } from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
import { isSellerOwner } from "@/lib/ticketing/marketplace";

const cancellable: CheckoutOrder["paymentState"][] = ["checkout_created", "awaiting_payment", "reconciliation_required", "expired", "rejected"];
const searchPage = z.object({ results: z.array(z.unknown()), paging: z.object({ total: z.number() }).optional() });
const preference = z.object({
  id: z.string(), external_reference: z.string(), collector_id: z.union([z.number(), z.string()]).transform(String),
  expires: z.boolean().optional(), expiration_date_to: z.string().nullish(),
});
const safeId = /^[a-zA-Z0-9_-]{1,150}$/;

function blocked(message = "O Mercado Pago ainda não confirmou o encerramento. Acompanhe o pedido antes de iniciar outra compra.") {
  return NextResponse.json({ code: "CHECKOUT_REVIEW_REQUIRED", message }, { status: 409 });
}

async function handlePOST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  if (!await isSellerOwner(scope)) return NextResponse.json({ code: "FORBIDDEN", message: "Somente o proprietário pode cancelar a compra." }, { status: 403 });
  const proof = await requireOrganizerFinancialMfa(request, scope);
  if (proof instanceof NextResponse) return proof;
  const { orderId } = await params;
  if (!mongoose.isObjectIdOrHexString(orderId)) return NextResponse.json({ message: "Pedido inválido." }, { status: 400 });
  const filter = { _id: orderId, organizationId: scope.organizationId };
  try {
    const order = await CheckoutOrderDB.findOne(filter).lean();
    if (!order) return NextResponse.json({ message: "Pedido não encontrado." }, { status: 404 });
    if (order.paymentState === "canceled") return NextResponse.json({ canceled: true });
    if (!cancellable.includes(order.paymentState) || order.packagePaidBy) return blocked("Este pedido possui um pagamento em análise ou concluído. Acompanhe a compra.");
    if (order.checkoutState === "opening" && Date.now() - order.createdAt.getTime() < 60_000) return blocked("O checkout ainda está sendo criado. Aguarde um momento.");
    const { connection } = await getMercadoPagoCheckout(order.mode);
    if (!connection || connection.collectorId !== order.collectorId) return blocked();
    const token = connection.token;
    async function lookup(path: string, init?: RequestInit) {
      const response = await mercadoPagoRequest(path, token, init, init?.method === "PUT" ? randomUUID() : undefined);
      if (!response.ok) throw new Error("Provider verification failed");
      return response.json();
    }
    async function assertNoCharge() {
      const charge = await CheckoutChargeDB.exists({ checkoutId: order!._id, organizationId: scope!.organizationId,
        status: { $nin: ["rejected", "cancelled", "canceled"] } });
      if (charge) throw new Error("Charge exists");
    }
    await assertNoCharge();

    let resource = order.providerResourceId;
    if (!resource) {
      // A timeout during creation does not prove that the provider did not create a resource.
      const query = new URLSearchParams({ external_reference: orderId, limit: "20" });
      const endpoint = order.kind === "monthly" ? "/preapproval/search?" : "/checkout/preferences/search?";
      const result = searchPage.parse(await lookup(endpoint + query));
      const matching = result.results.flatMap(raw => {
        const entry = z.object({ id: z.union([z.number(), z.string()]).transform(String), external_reference: z.string() }).safeParse(raw);
        return entry.success && entry.data.external_reference === orderId ? [entry.data.id] : [];
      });
      if (matching.length !== 1 || (result.paging && result.paging.total > result.results.length)) return blocked("Não foi possível localizar com segurança a cobrança anterior. Acompanhe o pedido ou entre em contato com o suporte.");
      resource = matching[0];
    }
    if (!safeId.test(resource)) return blocked();
    const resourcePath = (order.kind === "monthly" ? "/preapproval/" : "/checkout/preferences/") + encodeURIComponent(resource);

    if (order.kind === "monthly") {
      function verified(raw: unknown) {
        const a = recurringAgreement.parse(raw);
        if (a.id !== resource || a.external_reference !== orderId || a.collector_id !== order!.collectorId ||
          a.auto_recurring.currency_id !== order!.currency || a.auto_recurring.frequency !== 1 ||
          a.auto_recurring.frequency_type !== "months" || Math.round(a.auto_recurring.transaction_amount * 100) !== order!.amountCents)
          throw new Error("Agreement mismatch");
        return a;
      }
      async function assertNoInvoice() {
        const query = new URLSearchParams({ preapproval_id: resource!, limit: "20" });
        const invoices = searchPage.parse(await lookup("/authorized_payments/search?" + query));
        if (invoices.results.length || (invoices.paging?.total ?? 0) > 0) throw new Error("Invoice exists");
      }
      const agreement = verified(await lookup(resourcePath));
      if (!["pending", "cancelled", "canceled"].includes(agreement.status)) return blocked("A assinatura já foi autorizada ou está sendo processada. Acompanhe a compra.");
      await assertNoInvoice();
      if (agreement.status === "pending") {
        await lookup(resourcePath, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
      }
      const confirmed = verified(await lookup(resourcePath));
      if (!["cancelled", "canceled"].includes(confirmed.status)) return blocked();
      await assertNoInvoice();
    } else {
      function verified(raw: unknown) {
        const p = preference.parse(raw);
        if (p.id !== resource || p.external_reference !== orderId || p.collector_id !== order!.collectorId) throw new Error("Preference mismatch");
        return p;
      }
      function expired(p: z.infer<typeof preference>) {
        return p.expires === true && !!p.expiration_date_to && Date.parse(p.expiration_date_to) <= Date.now();
      }
      async function assertNoPayment() {
        const query = new URLSearchParams({ external_reference: orderId, limit: "20" });
        const payments = searchPage.parse(await lookup("/v1/payments/search?" + query));
        if ((payments.paging?.total ?? 0) > payments.results.length) throw new Error("Payment search incomplete");
        for (const raw of payments.results) {
          const p = z.object({ external_reference: z.string(), status: z.string() }).parse(raw);
          if (p.external_reference !== orderId || !["rejected", "cancelled", "canceled"].includes(p.status)) throw new Error("Payment exists");
        }
      }
      const current = verified(await lookup(resourcePath));
      await assertNoPayment();
      if (!expired(current)) {
        await lookup(resourcePath, { method: "PUT", body: JSON.stringify({
          expires: true, expiration_date_from: new Date(order.createdAt.getTime() - 60_000).toISOString(),
          expiration_date_to: new Date().toISOString(),
        }) });
      }
      if (!expired(verified(await lookup(resourcePath)))) return blocked();
      await assertNoPayment();
    }
    await assertNoCharge();
    const updated = await CheckoutOrderDB.updateOne({ ...filter, paymentState: { $in: cancellable }, packagePaidBy: null }, {
      $set: { paymentState: "canceled", providerResourceId: resource, checkoutExpiresAt: new Date(),
        ...(order.kind === "monthly" ? { providerSubscriptionState: "cancelled" } : {}) },
      $unset: { monthlySlot: 1, checkoutSlot: 1, checkoutUrl: 1 },
    });
    if (!updated.matchedCount) return blocked("O estado da compra mudou. Atualize o pedido antes de continuar.");
    return NextResponse.json({ canceled: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return blocked();
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/checkout/[orderId]/cancelar", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
