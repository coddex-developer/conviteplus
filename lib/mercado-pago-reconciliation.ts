import { z } from "zod";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockOrganizationBilling } from "@/lib/billing";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import SubscriptionDB from "@/models/SubscriptionDB";

const providerId = z.union([z.number().int().positive(), z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)]).transform(String);
const providerDate = z.string().transform((value) => new Date(value)).refine((value) => Number.isFinite(value.getTime()));

export const checkoutPayment = z.object({
  id: providerId, collector_id: providerId, external_reference: z.string().nullish(), live_mode: z.boolean(),
  currency_id: z.string(), transaction_amount: z.number().positive(), status: z.string().min(1).max(60),
  transaction_amount_refunded: z.number().nonnegative().optional(),
  date_last_updated: providerDate, date_approved: providerDate.nullish(),
});

export const recurringInvoice = z.object({ id: providerId, preapproval_id: providerId, payment: z.object({ id: providerId }).nullish() });
export const recurringAgreement = z.object({
  id: providerId, collector_id: providerId, external_reference: z.string(), status: z.string().min(1).max(60), last_modified: providerDate,
  auto_recurring: z.object({ frequency: z.number(), frequency_type: z.string(), currency_id: z.string(), transaction_amount: z.coerce.number() }),
});

export function paidInterval(approvedAt: Date, kind: "monthly" | "package", periodDays: number) {
  const end = new Date(approvedAt);
  if (kind === "package") {
    end.setUTCDate(end.getUTCDate() + periodDays);
    return end;
  }
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, last));
  return end;
}

export async function reconcileCheckoutPayment(checkoutId: string, payment: z.infer<typeof checkoutPayment>) {
  await CheckoutChargeDB.init();
  return withDbTransaction(async (session) => {
    const order = await CheckoutOrderDB.findById(checkoutId).session(session);
    if (!order) return;
    if (!(await lockOrganizationBilling(order.organizationId, session))) return;
    if (payment.collector_id !== order.collectorId || payment.currency_id !== "BRL" ||
      Math.round(payment.transaction_amount * 100) !== order.amountCents ||
      (order.kind === "package" && payment.external_reference !== checkoutId)) return;

    const filter = { mode: order.mode, providerPaymentId: payment.id };
    const existing = await CheckoutChargeDB.findOne(filter).session(session).lean();
    if (existing && (String(existing.checkoutId) !== checkoutId || existing.providerUpdatedAt > payment.date_last_updated)) return;
    const revoked = !!payment.transaction_amount_refunded || ["charged_back", "refunded", "cancelled", "in_mediation"].includes(payment.status);
    const approved = payment.status === "approved" && payment.date_approved && !revoked;
    if (approved && order.kind === "package" && !order.packagePaidBy) {
      order.packagePaidBy = payment.id;
      await order.save({ session });
    }
    const awarded = approved && (order.kind === "monthly" || order.packagePaidBy === payment.id);
    await CheckoutChargeDB.findOneAndUpdate(filter, { $set: {
      checkoutId: order._id, organizationId: order.organizationId, status: revoked && payment.status === "approved" ? "refunded" : payment.status,
      providerUpdatedAt: payment.date_last_updated, paidAt: payment.date_approved ?? null,
      validUntil: awarded ? paidInterval(payment.date_approved!, order.kind, order.periodDays) : null,
      packageCreditGrant: awarded && order.kind === "package" ? order.eventLimit : 0,
      monthlyEventLimit: awarded && order.kind === "monthly" ? order.eventLimit : 0,
      peoplePerEvent: awarded ? order.peoplePerEvent : 0,
    } }, { upsert: true, session, runValidators: true });

    if (order.kind === "monthly") {
      if (approved) {
        const validUntil = paidInterval(payment.date_approved!, "monthly", order.periodDays);
        await SubscriptionDB.findOneAndUpdate(
          { organizationId: order.organizationId },
          { $set: {
            planId: order.planId,
            planName: order.planName,
            priceCents: order.amountCents,
            maxActiveEvents: order.eventLimit,
            startedAt: payment.date_approved!,
            expiresAt: validUntil,
            revokedAt: null,
          } },
          { upsert: true, session, runValidators: true },
        );
      } else if (revoked) {
        await SubscriptionDB.updateOne(
          { organizationId: order.organizationId },
          { $set: { revokedAt: payment.date_last_updated } },
          { session },
        );
      }
    }
  });
}
