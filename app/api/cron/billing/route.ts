import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import SubscriptionDB from "@/models/SubscriptionDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import EventDB from "@/models/EventDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { syncMercadoPagoPayment } from "@/lib/mercado-pago-payment-sync";
import { runAutomationCycle } from "@/lib/notifications/cycle";
import { notifyOrganizationOwner } from "@/lib/notifications/triggers";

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
    createdAt: { $gte: since },
    paymentState: { $in: ["checkout_created", "awaiting_payment", "processing", "reconciliation_required", "expired"] },
  }).sort({ lastReconciliationAt: 1, _id: 1 }).limit(RECONCILE_BATCH).lean();
  let checked = 0;
  let failed = 0;
  for (const order of orders) {
    try {
      if (await syncMercadoPagoPayment(order)) checked++;
    } catch {
      failed++;
    }
  }
  return { ordersChecked: checked, ordersFailed: failed, ordersScanned: orders.length };
}

export async function GET(request: NextRequest) {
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
      await SubscriptionDB.updateOne(
        { _id: subscription._id, expiresAt: { $lte: now } },
        { $set: { status: "expired", suspendedReason: "coverage_expired" } },
      );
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
      await notifyOrganizationOwner("subscription_expired", subscription.organizationId, {
        dedupeKey: `subscription_expired:${subscription._id}:${subscription.expiresAt.toISOString()}`,
        payload: { planName: subscription.planName }, mode,
      });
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
          { _id: right.eventId, organizationId: right.organizationId },
          { $set: { published: false, "billingGrant.status": "expired", "billingGrant.validUntil": now } },
        );
        monthlyRightsExpired++;
      }
    }

    const packageRights = await EventPublicationDB.find({
      kind: "package",
      status: "active",
      validUntil: { $lte: now },
    }).lean();
    let packageRightsExpired = 0;
    for (const right of packageRights) {
      await EventPublicationDB.updateOne(
        { _id: right._id },
        { $set: { status: "expired", suspendedAt: now, suspendedReason: "publication_expired" } },
      );
      await EventDB.updateOne(
        { _id: right.eventId, organizationId: right.organizationId },
        { $set: { published: false, "billingGrant.status": "expired", "billingGrant.validUntil": now } },
      );
      packageRightsExpired++;
    }

    const expiredCharges = await CheckoutChargeDB.countDocuments({
      status: "approved",
      validUntil: { $lte: now },
    });

    // Roda depois da conciliação: lembretes de pendência só consideram o estado já consultado no provedor.
    const automations = await runAutomationCycle();

    return NextResponse.json({
      ran: true,
      ...reconciliation,
      automations,
      subscriptionsExpired,
      monthlyRightsExpired,
      packageRightsExpired,
      expiredApprovedChargesDetected: expiredCharges,
    });
  } catch (error) {
    console.error("Erro ao executar conciliação financeira:", error);
    return NextResponse.json({ message: "Falha ao executar conciliação financeira" }, { status: 500 });
  }
}
