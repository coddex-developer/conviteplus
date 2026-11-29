import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventDB from "@/models/EventDB";
import EventPublicationDB from "@/models/EventPublicationDB";

type Context = { params: Promise<{ orderId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const { orderId } = await params;
  if (!mongoose.isObjectIdOrHexString(orderId)) {
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Pedido inválido." }, { status: 400 });
  }
  const order = await CheckoutOrderDB.findOne({ _id: orderId, organizationId: scope.organizationId }).lean();
  if (!order) return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Pedido não encontrado." }, { status: 404 });
  const charge = await CheckoutChargeDB.findOne({ checkoutId: order._id }).sort({ providerUpdatedAt: -1 }).lean();
  let event = null;
  let publication = null;
  if (order.eventId) {
    event = await EventDB.findOne({ _id: order.eventId, organizationId: scope.organizationId })
      .select("_id eventName image published billingGrant")
      .lean();
    publication = await EventPublicationDB.findOne({ eventId: order.eventId, organizationId: scope.organizationId })
      .lean();
  }
  const paymentState = charge?.status === "approved"
    ? "approved"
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
      checkoutUrl: order.checkoutUrl,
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
    } : null,
    event: event ? {
      id: String(event._id),
      eventName: event.eventName,
      image: event.image,
      published: event.published !== false,
    } : null,
    publication: publication ? {
      kind: publication.kind,
      status: publication.status,
      validUntil: publication.validUntil,
    } : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
