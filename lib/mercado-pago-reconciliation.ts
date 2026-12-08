import { z } from "zod";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockOrganizationBilling } from "@/lib/billing";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import EventDB from "@/models/EventDB";
import { activateEventPublication } from "@/lib/billing";

const providerId = z.union([z.number().int().positive(), z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)]).transform(String);
const providerDate = z.string().transform((value) => new Date(value)).refine((value) => Number.isFinite(value.getTime()));

export const checkoutPayment = z.object({
  id: providerId, collector_id: providerId, external_reference: z.string().nullish(), live_mode: z.boolean(),
  currency_id: z.string(), transaction_amount: z.number().positive(), status: z.string().min(1).max(60),
  transaction_amount_refunded: z.number().nonnegative().optional(),
  payment_method_id: z.string().max(60).nullish(),
  date_last_updated: providerDate, date_approved: providerDate.nullish(),
});

export const recurringInvoice = z.object({ id: providerId, preapproval_id: providerId, payment: z.object({ id: providerId }).nullish() });
export const recurringAgreement = z.object({
  id: providerId, collector_id: providerId, external_reference: z.string(), status: z.string().min(1).max(60), last_modified: providerDate,
  auto_recurring: z.object({ frequency: z.number(), frequency_type: z.string(), currency_id: z.string(), transaction_amount: z.coerce.number() }),
});

export function paidInterval(approvedAt: Date, kind: "monthly" | "package", periodDays: number, existingExpiresAt?: Date) {
  const end = new Date(approvedAt);
  if (kind === "package") {
    // Créditos avulsos não expiram. A validade da publicação é controlada
    // separadamente quando o crédito é consumido.
    return end;
  }
  if (existingExpiresAt && existingExpiresAt.getTime() > approvedAt.getTime()) {
    end.setTime(existingExpiresAt.getTime());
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
  const outcome = await withDbTransaction(async (session) => {
    const order = await CheckoutOrderDB.findById(checkoutId).session(session);
    if (!order) return;
    if (!(await lockOrganizationBilling(order.organizationId, session))) return;
    if (payment.collector_id !== order.collectorId || payment.currency_id !== "BRL" ||
      Math.round(payment.transaction_amount * 100) !== order.amountCents ||
      (order.kind === "package" && payment.external_reference !== checkoutId)) return;

    const filter = { mode: order.mode, providerPaymentId: payment.id };
    const existing = await CheckoutChargeDB.findOne(filter).session(session).lean();
    if (existing && (String(existing.checkoutId) !== checkoutId || existing.providerUpdatedAt >= payment.date_last_updated)) return;
    const refundedAmount = Math.round((payment.transaction_amount_refunded ?? 0) * 100);
    const totalRevoked = ["charged_back", "refunded", "cancelled", "in_mediation"].includes(payment.status);
    const partiallyRefunded = !totalRevoked && payment.status === "approved" && refundedAmount > 0;
    const revoked = totalRevoked;
    const approved = payment.status === "approved" && payment.date_approved && !revoked;
    const previouslyApproved = existing?.status === "approved" && Boolean(existing.paidAt);
    const paymentState = revoked
      ? "refunded"
      : partiallyRefunded
        ? "partially_refunded"
        : approved
          ? "approved"
          : payment.status === "rejected"
            ? "rejected"
            : payment.status === "in_process"
              ? "processing"
              : "awaiting_payment";

    if (order.kind !== "package" || !order.packagePaidBy || order.packagePaidBy === payment.id) {
      const releaseMonthlySlot = order.kind === "monthly" && ["approved", "partially_refunded", "refunded"].includes(paymentState);
      const releaseCheckoutSlot = ["approved", "partially_refunded", "refunded"].includes(paymentState);
      await CheckoutOrderDB.updateOne(
        { _id: order._id },
        { $set: { paymentState }, ...((releaseMonthlySlot || releaseCheckoutSlot) ? { $unset: { ...(releaseMonthlySlot ? { monthlySlot: 1 } : {}), ...(releaseCheckoutSlot ? { checkoutSlot: 1 } : {}) } } : {}) },
        { session },
      );
    }

    if (approved && order.kind === "package" && !order.packagePaidBy) {
      order.packagePaidBy = payment.id;
      await order.save({ session });
    }
    const awarded = approved && (order.kind === "monthly" || order.packagePaidBy === payment.id);
    const publicationPeriodDays = order.publicationPeriodDays ?? 30;
    await CheckoutChargeDB.findOneAndUpdate(filter, { $set: {
      checkoutId: order._id, organizationId: order.organizationId, status: revoked && payment.status === "approved" ? "refunded" : payment.status,
      providerUpdatedAt: payment.date_last_updated, paidAt: payment.date_approved ?? existing?.paidAt ?? null,
      paymentState,
      refundedAmountCents: refundedAmount,
      paymentMethod: payment.payment_method_id ?? null,
      publicationPeriodDays,
      validUntil: awarded && order.kind === "monthly"
        ? paidInterval(payment.date_approved!, order.kind, order.periodDays)
        : null,
      packageCreditGrant: awarded && order.kind === "package" ? (order.eventLimit ?? 0) : 0,
      monthlyEventLimit: awarded && order.kind === "monthly" ? order.eventLimit : 0,
      peoplePerEvent: awarded ? order.peoplePerEvent : 0,
      ...(awarded && !previouslyApproved && !existing?.receiptStatus && order.mode === "production" && !partiallyRefunded ? { receiptStatus: "pending", receiptAttempts: 0 } : {}),
    } }, { upsert: true, session, runValidators: true });

    if (revoked) {
      const affectedCharge = await CheckoutChargeDB.findOne(filter).session(session).lean();
      if (affectedCharge) {
        const publicationMatch = {
          organizationId: order.organizationId,
          status: "active" as const,
          $or: [
            { chargeId: affectedCharge._id },
            { creditChargeId: affectedCharge._id },
            { "creditAllocations.creditChargeId": affectedCharge._id },
          ],
        };
        const affectedPublications = await EventPublicationDB.find(publicationMatch)
          .session(session)
          .lean();
        await EventPublicationDB.updateMany(
          publicationMatch,
          { $set: { status: "revoked", suspendedAt: payment.date_last_updated, suspendedReason: "payment_refunded" } },
          { session },
        );
        await EventDB.updateMany(
          {
            organizationId: order.organizationId,
            published: true,
            ticketingMode: { $ne: true },
            $or: [
              { "billingGrant.chargeId": affectedCharge._id },
              { _id: { $in: affectedPublications.map((publication) => publication.eventId) } },
            ],
          },
          { $set: { published: false, "billingGrant.status": "revoked" } },
          { session },
        );
      }
    }

    if (approved && !awarded && order.kind === "package" && !previouslyApproved) {
      // Pagamento real adicional para o mesmo pedido: preservado para decisão (crédito extra ou estorno autorizado).
      await BillingLedgerDB.create([{
        organizationId: order.organizationId,
        kind: "duplicate_payment",
        mode: order.mode,
        orderId: order._id,
        providerPaymentId: payment.id,
        amountCents: Math.round(payment.transaction_amount * 100),
        currency: "BRL",
        state: "review_required",
        metadata: { originalPaymentId: order.packagePaidBy },
        actorRole: "system",
      }], { session });
    } else if (approved && !previouslyApproved) {
      await BillingLedgerDB.create([{
        organizationId: order.organizationId,
        kind: "charge_approved",
        mode: order.mode,
        orderId: order._id,
        eventId: order.eventId ?? null,
        providerPaymentId: payment.id,
        amountCents: order.amountCents,
        currency: "BRL",
        state: "approved",
        metadata: { kind: order.kind, planId: order.planId, planName: order.planName },
        actorRole: "organizer",
        actorId: order.buyerId,
      }], { session });
    } else if (revoked) {
      await BillingLedgerDB.create([{
        organizationId: order.organizationId,
        kind: "charge_refunded",
        mode: order.mode,
        orderId: order._id,
        eventId: order.eventId ?? null,
        providerPaymentId: payment.id,
        amountCents: refundedAmount,
        currency: "BRL",
        state: payment.status,
        metadata: { kind: order.kind, planId: order.planId },
        actorRole: "system",
      }], { session });
    }

    if (order.kind === "monthly") {
      if (approved && !previouslyApproved) {
        const existingSubscription = await SubscriptionDB.findOne({ organizationId: order.organizationId }).session(session).lean();
        const validUntil = paidInterval(
          payment.date_approved!,
          "monthly",
          order.periodDays,
          existingSubscription?.expiresAt,
        );
        const nextPlan = existingSubscription?.pendingPlanId
          ? {
              planId: existingSubscription.pendingPlanId,
              planName: existingSubscription.pendingPlanName ?? order.planName,
              priceCents: existingSubscription.pendingPriceCents ?? order.amountCents,
              maxActiveEvents: existingSubscription.pendingMaxActiveEvents === null ? null : (existingSubscription.pendingMaxActiveEvents ?? order.eventLimit),
              peoplePerEvent: existingSubscription.pendingPeoplePerEvent ?? order.peoplePerEvent,
            }
          : {
              planId: order.planId,
              planName: order.planName,
              priceCents: order.amountCents,
              maxActiveEvents: order.eventLimit,
              peoplePerEvent: order.peoplePerEvent,
            };
        await SubscriptionDB.findOneAndUpdate(
          { organizationId: order.organizationId },
          { $set: {
            planId: nextPlan.planId,
            planName: nextPlan.planName,
            priceCents: nextPlan.priceCents,
            maxActiveEvents: nextPlan.maxActiveEvents,
            peoplePerEvent: nextPlan.peoplePerEvent,
            startedAt: payment.date_approved!,
            expiresAt: validUntil,
            revokedAt: null,
            status: "active",
            providerSubscriptionId: order.providerResourceId ?? null,
            providerSubscriptionState: "authorized",
            cancellationScheduledAt: null,
            pastDueAt: null,
            suspendedReason: null,
            nextChargeAt: validUntil,
            pendingPlanId: null,
            pendingPlanName: null,
            pendingPriceCents: null,
            pendingMaxActiveEvents: null,
            pendingPeoplePerEvent: null,
            pendingChangeEffectiveAt: null,
          } },
          { upsert: true, session, runValidators: true },
        );
        await BillingLedgerDB.create([{
          organizationId: order.organizationId,
          kind: "subscription_renewed",
          mode: order.mode,
          orderId: order._id,
          subscriptionId: existingSubscription?._id ?? null,
          providerPaymentId: payment.id,
          amountCents: order.amountCents,
          currency: "BRL",
          state: "active",
          metadata: { validUntil, planName: order.planName },
          actorRole: "system",
        }], { session });
      } else if (revoked && order.providerResourceId) {
        await SubscriptionDB.updateOne(
          { organizationId: order.organizationId, providerSubscriptionId: order.providerResourceId },
          { $set: { revokedAt: payment.date_last_updated, status: "cancelled", suspendedReason: "charge_refunded" } },
          { session },
        );
      } else if (payment.status === "rejected" && order.providerResourceId) {
        await SubscriptionDB.updateOne(
          { organizationId: order.organizationId, providerSubscriptionId: order.providerResourceId },
          { $set: { status: "past_due", pastDueAt: payment.date_last_updated, suspendedReason: "renewal_payment_rejected" } },
          { session },
        );
      }
    }

    let autoPublicationFailed = false;
    if (awarded && !previouslyApproved && order.autoPublishRequested && order.eventId) {
      await CheckoutChargeDB.updateOne(
        { mode: order.mode, providerPaymentId: payment.id },
        { $set: { autoPublishAttempted: true } },
        { session },
      );
      try {
        await activateEventPublication(
          order.organizationId,
          order.eventId,
          session,
          order.kind,
        );
        await CheckoutChargeDB.updateOne(
          { mode: order.mode, providerPaymentId: payment.id },
          { $set: { autoPublishedAt: new Date() } },
          { session },
        );
      } catch (error) {
        autoPublicationFailed = true;
        await BillingLedgerDB.create([{
          organizationId: order.organizationId,
          kind: "publication_suspended",
          mode: order.mode,
          orderId: order._id,
          eventId: order.eventId,
          providerPaymentId: payment.id,
          state: "failed",
          metadata: { message: error instanceof Error ? error.message : "Publicação automática não concluída." },
          actorRole: "system",
        }], { session });
      }
    }
    const notices: {type:string;dedupeKey:string;payload:Record<string,unknown>}[] = [];
    const money={planName:order.planName,amountCents:order.amountCents,orderId:String(order._id)};
    if (autoPublicationFailed && order.eventId) notices.push({type:"auto_publication_failed",dedupeKey:`auto_publication_failed:${payment.id}`,payload:{...money,eventId:String(order.eventId)}});
    if (payment.status==="rejected" && existing?.status!=="rejected") notices.push({type:"payment_rejected",dedupeKey:`payment_rejected:${payment.id}`,payload:money});
    else if (payment.status==="refunded" && existing?.status!=="refunded") notices.push({type:"payment_refunded",dedupeKey:`payment_refunded:${payment.id}`,payload:money});
    else if (["charged_back","in_mediation"].includes(payment.status) && existing?.status!==payment.status) notices.push({type:"payment_disputed",dedupeKey:`payment_disputed:${payment.id}:${payment.status}`,payload:money});
    else if (partiallyRefunded && refundedAmount!==(existing?.refundedAmountCents??0)) notices.push({type:"payment_partially_refunded",dedupeKey:`payment_partially_refunded:${payment.id}:${refundedAmount}`,payload:{...money,refundedAmountCents:refundedAmount}});
    return {receiptQueued:Boolean(awarded && !previouslyApproved && !existing?.receiptStatus && order.mode === "production" && !partiallyRefunded), notices, mode:order.mode,buyerId:order.buyerId,organizationId:order.organizationId,orderId:order._id,eventId:order.eventId};
  });
  if (outcome?.mode === "production" && outcome.notices.length) {
    try { const {notifyUser}=await import("@/lib/notifications/triggers"); for(const notice of outcome.notices) await notifyUser(notice.type,outcome.buyerId,{organizationId:outcome.organizationId,orderId:outcome.orderId,eventId:outcome.eventId,mode:outcome.mode,providerPaymentId:payment.id,dedupeKey:notice.dedupeKey,payload:notice.payload}); const {flushOutboxSoon}=await import("@/lib/notifications/flush");flushOutboxSoon(3); } catch(error){console.error("Falha ao agendar aviso financeiro",error);}
  }
  if (outcome?.receiptQueued) {
    try {
      const { sendPendingBillingReceipts } = await import("@/lib/billing-receipt-email");
      await sendPendingBillingReceipts(payment.id);
    } catch (error) { console.error("Falha ao disparar comprovante de pagamento:", error); }
  }
}
