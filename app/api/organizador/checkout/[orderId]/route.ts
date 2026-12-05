import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { mercadoPagoCheckoutUrl } from "@/lib/mercado-pago";
import { syncMercadoPagoPayment } from "@/lib/mercado-pago-payment-sync";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventDB from "@/models/EventDB";
import EventPublicationDB from "@/models/EventPublicationDB";

type Context = { params: Promise<{ orderId: string }> };

async function checkoutStatus(request: NextRequest, { params }: Context, refresh = false) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const { orderId } = await params;
  if (!mongoose.isObjectIdOrHexString(orderId)) {
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Pedido inválido." }, { status: 400 });
  }
  const filter = { _id: orderId, organizationId: scope.organizationId };
  let order = await CheckoutOrderDB.findOne(filter).lean();
  if (!order) return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Pedido não encontrado." }, { status: 404 });
  if (refresh) {
    try {
      const refreshed = await syncMercadoPagoPayment(order, request.nextUrl.searchParams.get("payment_id") ?? undefined);
      if (refreshed) order = await CheckoutOrderDB.findOne(filter).lean() ?? order;
    } catch {
      console.error("Não foi possível conferir a cobrança com o Mercado Pago.");
    }
  }
  const charge = await CheckoutChargeDB.findOne({
    checkoutId: order._id,
    ...(order.packagePaidBy && { providerPaymentId: order.packagePaidBy }),
  }).sort({ providerUpdatedAt: -1 }).lean();
  let event = null;
  let publication = null;
  if (order.eventId) {
    event = await EventDB.findOne({ _id: order.eventId, organizationId: scope.organizationId })
      .select("_id eventName image published billingGrant localCoverPending")
      .lean();
    publication = await EventPublicationDB.findOne({ eventId: order.eventId, organizationId: scope.organizationId })
      .lean();
  }
  const checkoutExpired = Boolean(order.checkoutExpiresAt && order.checkoutExpiresAt.getTime() <= Date.now());
  const paymentState = charge?.status === "approved" && charge.paidAt
    ? charge.paymentState === "partially_refunded" ? "partially_refunded" : "approved"
    : charge?.status === "rejected"
      ? "rejected"
      : charge?.status === "refunded"
        ? "refunded"
        : charge?.status === "in_mediation" || charge?.status === "charged_back"
          ? "disputed"
          : order.paymentState;
  return NextResponse.json({
    order: {
      id: String(order._id),
      planName: order.planName,
      kind: order.kind,
      amountCents: order.amountCents,
      currency: order.currency,
      periodDays: order.periodDays,
      creditValidityDays: order.creditValidityDays,
      publicationPeriodDays: order.publicationPeriodDays,
      eventLimit: order.eventLimit,
      peoplePerEvent: order.peoplePerEvent,
      paymentState,
      checkoutState: order.checkoutState,
      checkoutExpiresAt: order.checkoutExpiresAt ?? null,
      checkoutUrl: !checkoutExpired && order.checkoutState === "ready" && ["checkout_created", "awaiting_payment", "rejected"].includes(paymentState) && (!order.providerSubscriptionState || order.providerSubscriptionState === "pending") ? mercadoPagoCheckoutUrl(order.checkoutUrl ?? "") : null,
      eventId: order.eventId ? String(order.eventId) : null,
      purchaseContext: order.purchaseContext,
      intendedAction: order.intendedAction,
      autoPublishRequested: order.autoPublishRequested,
      createdAt: order.createdAt,
    },
    charge: charge ? {
      status: charge.status,
      paymentState: charge.paymentState,
      paidAt: charge.paidAt,
      validUntil: charge.validUntil,
      refundedAmountCents: charge.refundedAmountCents,
      autoPublishAttempted: charge.autoPublishAttempted,
      autoPublishedAt: charge.autoPublishedAt,
      packageCreditGrant: charge.packageCreditGrant,
    } : null,
    event: event ? {
      id: String(event._id),
      eventName: event.eventName,
      image: event.image,
      published: event.published !== false,
      localCoverPending: event.localCoverPending === true,
    } : null,
    publication: publication ? {
      kind: publication.kind,
      status: publication.status,
      validUntil: publication.validUntil,
    } : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest, context: Context) {
  return checkoutStatus(request, context);
}

export async function POST(request: NextRequest, context: Context) {
  return checkoutStatus(request, context, true);
}
