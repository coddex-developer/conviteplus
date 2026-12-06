import type { Types } from "mongoose";
import { z } from "zod";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoPaymentId } from "@/lib/checkout-return";
import { matchesMercadoPagoEnvironment, mercadoPagoRequest } from "@/lib/mercado-pago";
import { checkoutPayment, reconcileCheckoutPayment, recurringAgreement, recurringInvoice } from "@/lib/mercado-pago-reconciliation";
import CheckoutOrderDB, { type CheckoutOrder } from "@/models/CheckoutOrderDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";

const searchResults = z.object({ results: z.array(z.unknown()), paging: z.object({ total: z.number() }).optional() });

export async function syncMercadoPagoPayment(order: CheckoutOrder & { _id: Types.ObjectId }, paymentHint?: string) {
  if (order.paymentState === "approved" || order.paymentState === "partially_refunded" ||
    order.paymentState === "refunded" || order.paymentState === "disputed") return false;

  const now = new Date();
  const claimed = await CheckoutOrderDB.updateOne({
    _id: order._id,
    organizationId: order.organizationId,
    paymentState: order.paymentState,
    $or: [
      { lastReconciliationAt: null },
      { lastReconciliationAt: { $lt: new Date(now.getTime() - 10_000) } },
    ],
  }, { $set: { lastReconciliationAt: now } }, { timestamps: false });
  if (!claimed.matchedCount) return false;

  const settings = await MercadoPagoSettingsDB.findOne({ mode: order.mode })
    .select("collectorId testSeller +tokenEncrypted").lean();
  const token = decryptAdminSecret(settings?.tokenEncrypted);
  if (!token || !settings || settings.collectorId !== order.collectorId) return false;

  const reference = String(order._id);
  const testSeller = settings.testSeller;
  async function lookup(path: string): Promise<unknown> {
    const response = await mercadoPagoRequest(path, token!);
    return response.ok ? response.json() : null;
  }
  function verified(raw: unknown) {
    const parsed = checkoutPayment.safeParse(raw);
    if (!parsed.success) return null;
    const payment = parsed.data;
    if (payment.collector_id !== order.collectorId || payment.currency_id !== order.currency ||
      Math.round(payment.transaction_amount * 100) !== order.amountCents ||
      !matchesMercadoPagoEnvironment(order.mode, payment.live_mode, testSeller) ||
      (order.kind === "package" && payment.external_reference !== reference)) return null;
    return payment;
  }

  let candidates: Array<ReturnType<typeof verified>>;
  if (order.kind === "package") {
    const hint = paymentHint && mercadoPagoPaymentId.test(paymentHint)
      ? verified(await lookup(`/v1/payments/${paymentHint}`)) : null;
    if (hint?.id === paymentHint && hint?.status === "approved" && hint.date_approved) {
      candidates = [hint];
    } else {
      const search = new URLSearchParams({ external_reference: reference, sort: "date_created", criteria: "desc", limit: "10" });
      const result = searchResults.safeParse(await lookup(`/v1/payments/search?${search}`));
      candidates = [...(result.success ? result.data.results.map(verified) : []), hint?.id === paymentHint ? hint : null];
    }
  } else {
    const agreementId = order.providerResourceId;
    if (!agreementId) return false;
    const query = new URLSearchParams({ preapproval_id: agreementId, limit: "10" });
    const [agreement, invoices] = await Promise.all([
      lookup(`/preapproval/${encodeURIComponent(agreementId)}`).then(recurringAgreement.safeParse),
      lookup(`/authorized_payments/search?${query}`).then(searchResults.safeParse),
    ]);
    if (!agreement.success || !invoices.success) return false;
    const detail = agreement.data;
    const terms = detail.auto_recurring;
    if (detail.id !== agreementId || detail.collector_id !== order.collectorId || detail.external_reference !== reference ||
      terms.frequency !== 1 || terms.frequency_type !== "months" || terms.currency_id !== order.currency ||
      Math.round(terms.transaction_amount * 100) !== order.amountCents) return false;

    if (["cancelled", "canceled"].includes(detail.status) && invoices.data.results.length === 0 && (invoices.data.paging?.total ?? 0) === 0) {
      const ended = await CheckoutOrderDB.updateOne({ _id: order._id, organizationId: order.organizationId,
        paymentState: { $in: ["checkout_created", "awaiting_payment", "reconciliation_required", "expired", "rejected"] },
        $or: [{ providerSubscriptionUpdatedAt: null }, { providerSubscriptionUpdatedAt: { $lte: detail.last_modified } }],
      }, { $set: { paymentState: "canceled", providerSubscriptionState: "cancelled", providerSubscriptionUpdatedAt: detail.last_modified },
        $unset: { checkoutSlot: 1, monthlySlot: 1, checkoutUrl: 1 } });
      return Boolean(ended.matchedCount);
    }
    const ids = invoices.data.results.flatMap((raw) => {
      const invoice = recurringInvoice.safeParse(raw);
      return invoice.success && invoice.data.preapproval_id === agreementId && invoice.data.payment
        ? [invoice.data.payment.id] : [];
    });
    candidates = await Promise.all([...new Set(ids)].slice(0, 3).map(async (id) => {
      const payment = verified(await lookup(`/v1/payments/${encodeURIComponent(id)}`));
      return payment?.id === id ? payment : null;
    }));
  }

  const payment = candidates.find((candidate) => candidate?.status === "approved" && candidate.date_approved)
    ?? candidates.find((candidate) => candidate !== null);
  if (!payment) return false;
  await reconcileCheckoutPayment(reference, payment);
  return true;
}
