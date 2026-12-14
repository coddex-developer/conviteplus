import { withApiContract, logApiError } from "@/shared/http/contract";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import SubscriptionDB from "@/models/SubscriptionDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import EventDB from "@/models/EventDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { runAutomationCycle } from "@/lib/notifications/cycle";
import { notifyOrganizationOwner } from "@/lib/notifications/triggers";
import { syncMercadoPagoPayment } from "@/lib/mercado-pago-payment-sync";
import { closeUnpaidCheckout } from "@/lib/checkout-closure";

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : header;
  if (!token) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const RECONCILE_BATCH = 25;
const RECONCILE_WINDOW_DAYS = 30;

async function reconcilePendingOrders(now: Date) {
  const since = new Date(now.getTime() - RECONCILE_WINDOW_DAYS * 86_400_000);
  // Expirações locais não encerram a cobrança: o provedor pode aprovar depois.
  const orders = await CheckoutOrderDB.find({
    $or:[{createdAt:{$gte:since}},{supersededAt:{$type:"date"}}],
    paymentState: { $in: ["checkout_created", "awaiting_payment", "processing", "reconciliation_required", "expired"] },
  }).sort({ lastReconciliationAt: 1, _id: 1 }).limit(RECONCILE_BATCH).lean();
  let checked = 0;
  let failed = 0;
  for (const order of orders) {
    try {
      if(order.supersededAt&&order.paymentState!=="processing"){
        const result=await closeUnpaidCheckout(String(order._id),order.organizationId);
        if(result.closed){checked++;continue;}
        // Recovery may have discovered and verified the provider ID. Refresh
        // before the normal payment sync so late payments remain credited.
        const current=await CheckoutOrderDB.findById(order._id).lean();
        if(current&&await syncMercadoPagoPayment(current))checked++;
        await CheckoutOrderDB.updateOne({_id:order._id,supersededAt:{$type:"date"}},{$set:{lastReconciliationAt:new Date()}},{timestamps:false});
      }else if (await syncMercadoPagoPayment(order)) checked++;
    } catch {
      failed++;
    }
  }
  return { ordersChecked: checked, ordersFailed: failed, ordersScanned: orders.length };
}

async function handleGET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ message: "Não autorizado" }, { status: 401 });
  }
  try {
    await dbConnect();
    const now = new Date();
    const mode = await mercadoPagoActiveMode();
    const reconciliation = await reconcilePendingOrders(now);
    const expiredSubscriptions = await SubscriptionDB.find({
      expiresAt: { $lte: now },
      revokedAt: null,
      status: { $nin: ["expired", "cancelled"] },
    }).lean();
    let subscriptionsExpired = 0;
    for (const subscription of expiredSubscriptions) {
      const expired = await SubscriptionDB.updateOne(
        { _id: subscription._id, expiresAt: { $lte: now }, revokedAt:null,status:{$nin:["expired","cancelled"]} },
        { $set: { status: "expired", suspendedReason: "coverage_expired" } },
      );
      if (!expired.modifiedCount) continue;
      await BillingLedgerDB.create([{
        organizationId: subscription.organizationId,
        kind: "publication_suspended",
        mode,
        subscriptionId: subscription._id,
        state: "expired",
        metadata: { reason: "coverage_expired", expiresAt: subscription.expiresAt },
        actorRole: "system",
      }]);
      subscriptionsExpired++;
      try {
      if (await CheckoutChargeDB.exists({organizationId:subscription.organizationId,mode:"production",paidAt:subscription.startedAt,status:"approved"})) await notifyOrganizationOwner("subscription_expired",subscription.organizationId,{dedupeKey:`subscription_expired:${subscription._id}:${subscription.expiresAt.toISOString()}`,payload:{planName:subscription.planName,expiresAt:subscription.expiresAt.toISOString()},mode:"production"});
      } catch { logApiError("Falha ao agendar vencimento"); }
    }

    const monthlyRights = await EventPublicationDB.find({
      kind: "monthly",
      status: "active",
    }).lean();
    let monthlyRightsExpired = 0;
    for (const right of monthlyRights) {
      const subscription = right.subscriptionId
        ? await SubscriptionDB.findById(right.subscriptionId).lean()
        : await SubscriptionDB.findOne({ organizationId: right.organizationId }).lean();
      const active = Boolean(
        subscription &&
        subscription.revokedAt == null &&
        subscription.expiresAt.getTime() > now.getTime() &&
        subscription.status !== "past_due",
      );
      if (!active) {
        await EventPublicationDB.updateOne(
          { _id: right._id },
          { $set: { status: "expired", suspendedAt: now, suspendedReason: "subscription_expired" } },
        );
        await EventDB.updateOne(
          { _id: right.eventId, organizationId: right.organizationId, ticketingMode: { $ne: true } },
          { $set: { published: false, "billingGrant.status": "expired", "billingGrant.validUntil": now } },
        );
        monthlyRightsExpired++;
      }
    }

    // The request-time guard already denies expired links; this job reconciles persisted status.
    // Match the exact cycle so a concurrent republication cannot be expired by an older cron run.
    const expiredPackages = await EventPublicationDB.find({ kind: "package", status: "active", validUntil: { $lte: now, $ne: null } }).sort({ validUntil: 1 }).limit(200).lean();
    let packageRightsExpired = 0;
    for (const right of expiredPackages) {
      const changed = await withDbTransaction(async session => {
        const expired = await EventPublicationDB.updateOne({ _id: right._id, kind: "package", status: "active", validUntil: right.validUntil }, { $set: { status: "expired", suspendedAt: now, suspendedReason: "publication_expired" } }, { session });
        if (!expired.modifiedCount) return false;
        await EventDB.updateOne({ _id: right.eventId, organizationId: right.organizationId, ticketingMode: { $ne: true }, "billingGrant.kind": "package", "billingGrant.status": "active", "billingGrant.validUntil": right.validUntil }, { $set: { published: false, "billingGrant.status": "expired" } }, { session });
        await BillingLedgerDB.create([{ organizationId: right.organizationId, eventId: right.eventId, chargeId: right.chargeId, mode: right.mode, kind: "publication_suspended", state: "expired", metadata: { reason: "publication_expired", validUntil: right.validUntil }, actorRole: "system" }], { session });
        return true;
      });
      if (changed) packageRightsExpired++;
    }

    const expiredCharges = await CheckoutChargeDB.countDocuments({
      status: "approved",
      validUntil: { $lte: now, $ne: null },
    });

    const automations = await runAutomationCycle(15);
    return NextResponse.json({
      ran: true,
      automations,
      ...reconciliation,
      subscriptionsExpired,
      monthlyRightsExpired,
      packageRightsExpired,
      expiredApprovedChargesDetected: expiredCharges,
    });
  } catch {
    logApiError("Erro ao executar conciliação financeira:");
    return NextResponse.json({ message: "Falha ao executar conciliação financeira" }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/billing", kind: "cron",
  body: { type: "none" }, origin: "none",
  rate: "none",
  reason: "Autenticação de máquina com segredo comparado em tempo constante e repetição controlada pelos workers.",
  response: "preserve",
}, handleGET);
