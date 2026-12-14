import { withDbTransaction } from "@/lib/db-transaction";
import OrganizationDB from "@/models/OrganizationDB";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { mercadoPagoActiveMode, mercadoPagoCheckoutUrl, mercadoPagoRequest } from "@/lib/mercado-pago";
import { checkoutUnavailableMessage, getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import PlanDB from "@/models/PlanDB";
import UserDB from "@/models/UserDB";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import mongoose from "mongoose";
import { countEventPeople, getBillingEntitlements, isEventPublicationActive } from "@/lib/billing";
import { createCheckoutReturnToken } from "@/lib/checkout-return";
import {checkoutDeadlinePassed,closeUnpaidCheckout} from "@/lib/checkout-closure";

const bodySchema = z.object({
  planId: z.string().regex(/^[a-f0-9]{24}$/i),
  nonce: z.uuid(),
  payerEmail: z.email().max(254).optional(),
  eventId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  purchaseContext: z.enum(["publication", "subscription", "credits", "renewal", "upgrade"]).optional(),
  intendedAction: z.enum(["publish", "contract", "renew", "upgrade"]).optional(),
  autoPublishRequested: z.boolean().optional(),
}).strict();
const methodResult = z.object({ id: z.string().min(1).max(150), init_point: z.string().optional(), sandbox_init_point: z.string().optional() });

function pendingCheckoutFilter(organizationId: mongoose.Types.ObjectId, mode: "test" | "production") {
  return { organizationId, mode, $or: [
    { monthlySlot: true },
    { checkoutSlot: true },
    { paymentState: { $in: ["checkout_created", "awaiting_payment", "processing", "reconciliation_required", "expired"] as const },
      providerSubscriptionState: { $nin: ["cancelled","canceled"] }, supersededAt:null },
    { paymentState: "processing" as const },
    { paymentState: { $in: ["awaiting_payment", "reconciliation_required", "expired"] as const },
      providerSubscriptionState: { $in: ["authorized", "paused"] } },
  ] };
}

// A new intentional purchase replaces the buyer's earlier unpaid attempt.
// Concurrent requests are never allowed to cancel a checkout created after they began.
async function resolvePendingCheckout(organizationId:mongoose.Types.ObjectId,mode:"test"|"production",buyerId:mongoose.Types.ObjectId,startedAt:Date){
  for(let attempt=0;attempt<5;attempt++){
    const order=await CheckoutOrderDB.findOne(pendingCheckoutFilter(organizationId,mode)).lean();
    if(!order)return null;
    if(order.createdAt&&order.createdAt>=startedAt)return {order,reviewMessage:"Outra compra está sendo aberta. Aguarde um instante."};
    if(String(order.buyerId)!==String(buyerId)&&!checkoutDeadlinePassed(order))return {order,reviewMessage:"Outra pessoa desta organização iniciou uma compra."};
    const result=await closeUnpaidCheckout(String(order._id),organizationId,false,true);
    if(!result.closed)return {order,reviewMessage:result.message};
  }
  const order=await CheckoutOrderDB.findOne(pendingCheckoutFilter(organizationId,mode)).lean();
  return order?{order,reviewMessage:"Há pagamentos anteriores que ainda precisam ser conferidos."}:null;
}

function checkoutConflict(order: { _id: unknown; planName: string; kind: string; amountCents: number; paymentState: string; checkoutState: string; checkoutUrl?: string | null; checkoutExpiresAt?: Date | null; createdAt: Date; eventId?: unknown; providerSubscriptionState?: string | null }, reviewMessage?: string) {
  const expired = checkoutDeadlinePassed(order);
  const resumeUrl = !expired && order.checkoutState === "ready" && ["checkout_created", "awaiting_payment", "rejected"].includes(order.paymentState) &&
    (!order.providerSubscriptionState || order.providerSubscriptionState === "pending") ? mercadoPagoCheckoutUrl(order.checkoutUrl ?? "") : null;
  return NextResponse.json({ code: "CHECKOUT_ALREADY_OPEN", message: "Você possui uma compra não concluída.", pendingCheckout: {
    id: String(order._id), planName: order.planName, kind: order.kind, amountCents: order.amountCents,
    paymentState: order.paymentState, createdAt: order.createdAt, expiresAt: order.checkoutExpiresAt ?? null,
    expired, resumeUrl, reviewMessage:reviewMessage??null, eventId: order.eventId ? String(order.eventId) : null,
  } }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
}

async function handleGET(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const eventId = request.nextUrl.searchParams.get("eventId");
    if (eventId && !/^[a-f0-9]{24}$/i.test(eventId)) {
      return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento inválido." }, { status: 400 });
    }
    // Confirmation does not need offers, checkout credentials or provider
    // availability. Keep the full catalog response for the purchase journey.
    if (request.nextUrl.searchParams.get("view") === "publication") {
      if (!eventId) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Informe o evento." }, { status: 400 });
      const [buyer, event] = await Promise.all([
        UserDB.findById(scope.userId).select("login active role").lean(),
        EventDB.findOne({ _id: eventId, organizationId: scope.organizationId, archivedAt: null })
          .select("_id organizationId billingGrant eventName image localCoverPending published").lean(),
      ]);
      if (!buyer || !buyer.active || buyer.role !== "organizer") return organizerAuthorizationError();
      if (!event) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento não encontrado." }, { status: 404 });
      const entitlements = await getBillingEntitlements(scope.organizationId, event._id);
      return NextResponse.json({
        entitlements,
        event: {
          id: String(event._id),
          eventName: event.eventName,
          image: event.image,
          localCoverPending: event.localCoverPending === true,
          published: event.published !== false && await isEventPublicationActive(event),
        },
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const mode = await mercadoPagoActiveMode();
    const [buyer, entitlements, offers, checkout] = await Promise.all([
      UserDB.findById(scope.userId).select("login active role").lean(),
      eventId
        ? getBillingEntitlements(scope.organizationId, new mongoose.Types.ObjectId(eventId))
        : getBillingEntitlements(scope.organizationId),
      PlanDB.find({ available: true, purchaseKind: { $in: ["monthly", "package"] }, peoplePerEvent: { $gt: 0 }, priceCents: { $gt: 0 } })
        .sort({ purchaseKind: 1, priceCents: 1 }).lean(),
      getMercadoPagoCheckout(mode),
    ]);
    if (!buyer || !buyer.active || buyer.role !== "organizer") return organizerAuthorizationError();
    const catalog = {
      mode,
      entitlements,
      checkoutAvailability: checkout.availability,
      offers: offers.map((offer) => ({
        id: String(offer._id),
        name: offer.name,
        description: offer.description,
        descriptionRich: offer.descriptionRich ?? "",
        purchaseKind: offer.purchaseKind,
        priceCents: offer.priceCents,
        periodDays: offer.periodDays,
        creditValidityDays: offer.creditValidityDays ?? null,
        publicationPeriodDays: offer.publicationPeriodDays ?? 30,
        maxActiveEvents: offer.maxActiveEvents,
        peoplePerEvent: offer.peoplePerEvent,
      })),
    };
    if (eventId) {
      const event = await EventDB.findOne({ _id: eventId, organizationId: scope.organizationId, archivedAt: null })
        .select("_id organizationId billingGrant eventName image localCoverPending dateOfEvent timeOfEvent addressOfEvent city state published")
        .lean();
      if (!event) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento não encontrado." }, { status: 404 });
      return NextResponse.json({
        ...catalog,
        event: {
          id: String(event._id),
          eventName: event.eventName,
          image: event.image,
          localCoverPending: event.localCoverPending === true,
          dateOfEvent: event.dateOfEvent,
          timeOfEvent: event.timeOfEvent,
          addressOfEvent: event.addressOfEvent,
          city: event.city,
          state: event.state,
          published: event.published !== false && await isEventPublicationActive(event),
        },
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json(catalog, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    logApiError("Não foi possível consultar a elegibilidade financeira.");
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível consultar as ofertas." }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest) {
  const startedAt=new Date();
  let openedOrder: string | undefined;
  let conflictScope: Awaited<ReturnType<typeof getOrganizerScope>> = null;
  let conflictMode: "test" | "production" | undefined;
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Oferta inválida." }, { status: 400 });
    const mode = await mercadoPagoActiveMode();
    const { connection, availability } = await getMercadoPagoCheckout(mode);
    if (!connection) return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: checkoutUnavailableMessage }, { status: 503 });

    conflictScope = scope;
    conflictMode = mode;
    const { planId, nonce, eventId, purchaseContext, intendedAction, autoPublishRequested } = parsed.data;
    const plan = await PlanDB.findOne({ _id: planId, available: true }).lean();
    if (!plan || (plan.purchaseKind !== "monthly" && plan.purchaseKind !== "package") || !plan.peoplePerEvent || plan.priceCents <= 0) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Oferta indisponível." }, { status: 404 });
    }
    if (plan.purchaseKind === "monthly") {
      const existingSubscription = await SubscriptionDB.findOne({ organizationId: scope.organizationId, revokedAt: null, expiresAt: { $gt: new Date() } }).lean();
      if (existingSubscription) {
        // Only prepaid/manual coverage without a provider agreement can be renewed early.
        // Never create a second recurring agreement for an existing Mercado Pago subscription.
        const earlyManualRenewal = intendedAction === "renew" && purchaseContext === "renewal" && !eventId &&
          !existingSubscription.providerSubscriptionId && !existingSubscription.pastDueAt &&
          existingSubscription.status === "active" && String(existingSubscription.planId) === planId &&
          existingSubscription.expiresAt.getTime() - Date.now() <= 7 * 86400000;
        if (!earlyManualRenewal) {
          return NextResponse.json({ code: "SUBSCRIPTION_ACTIVE", message: "Você já possui uma assinatura vigente. Consulte sua cobertura e a cobrança atual antes de renovar." }, { status: 409 });
        }
      }
    }
    const buyer = await UserDB.findById(scope.userId).select("login active role").lean();
    if (!buyer || !buyer.active || buyer.role !== "organizer") return organizerAuthorizationError();
    if (!availability[plan.purchaseKind]) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: checkoutUnavailableMessage }, { status: 503 });
    }
    const testBuyerEmail = process.env.MERCADO_PAGO_TEST_BUYER_EMAIL?.trim();
    const validTestBuyerEmail = testBuyerEmail && z.email().safeParse(testBuyerEmail).success ? testBuyerEmail : null;
    const productionBuyerEmail = typeof buyer.login === "string" && z.email().safeParse(buyer.login).success
      ? buyer.login
      : null;
    if (mode === "test" && plan.purchaseKind === "monthly" && !validTestBuyerEmail) {
      return NextResponse.json({
        code: "CHECKOUT_CONFIGURATION",
        message: "A compra de assinatura de teste precisa de um comprador configurado pelo administrador.",
      }, { status: 503 });
    }
    if (mode === "production" && plan.purchaseKind === "monthly" && !productionBuyerEmail) {
      return NextResponse.json({
        code: "CHECKOUT_CONFIGURATION",
        message: "A conta do organizador precisa de um e-mail válido para autorizar a assinatura.",
      }, { status: 409 });
    }
    const monthlyPayerEmail = mode === "test" ? validTestBuyerEmail : productionBuyerEmail;

    let peoplePerEvent = 0;
    let localCoverPending = false;
    if (eventId) {
      const event = await EventDB.findOne({ _id: eventId, organizationId: scope.organizationId, archivedAt: null })
        .select("_id organizationId billingGrant eventName localCoverPending dateOfEvent timeOfEvent addressOfEvent city state published")
        .lean();
      if (!event) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento não encontrado.", eventId }, { status: 404 });
      if (!event.eventName || !event.dateOfEvent || !event.timeOfEvent || !event.addressOfEvent || !event.city || !event.state) {
        return NextResponse.json({ code: "EVENT_NOT_READY", message: "Complete as informações do evento antes de contratar.", eventId }, { status: 409 });
      }
      if (event.published !== false && await isEventPublicationActive(event)) {
        return NextResponse.json({ code: "EVENT_ALREADY_PUBLISHED", message: "Este evento já está publicado.", eventId }, { status: 409 });
      }
      localCoverPending = event.localCoverPending === true;
      peoplePerEvent = await countEventPeople(eventId);
      if (peoplePerEvent > plan.peoplePerEvent) {
        return NextResponse.json({
          code: "GUEST_LIMIT_EXCEEDED",
          message: "Esta oferta não comporta a quantidade atual de pessoas deste evento.",
          eventId,
          requiredPeopleCapacity: peoplePerEvent,
          currentPeopleCapacity: plan.peoplePerEvent,
        }, { status: 409 });
      }
    }

    const creditValidityDays = null;
    const publicationPeriodDays = plan.purchaseKind === "package" ? (plan.publicationPeriodDays ?? 30) : 30;
    await CheckoutOrderDB.init();
    const filter = { organizationId: scope.organizationId, nonce };
    const existing = await CheckoutOrderDB.findOne(filter).lean();
    if (existing) {
      const expired = checkoutDeadlinePassed(existing);
      const url = mercadoPagoCheckoutUrl(existing.checkoutUrl ?? "");
      if (!existing.supersededAt && String(existing.buyerId)===String(scope.userId) && existing.mode === mode && String(existing.planId) === planId && existing.amountCents===plan.priceCents &&
        String(existing.eventId ?? "") === (eventId ?? "") && !expired &&
        existing.checkoutState === "ready" && existing.paymentState === "awaiting_payment" && existing.checkoutSlot === true &&
        (!existing.providerSubscriptionState || existing.providerSubscriptionState === "pending") && url) {
        return NextResponse.json({ url, orderId: String(existing._id), paymentState: existing.paymentState,
          eventId: existing.eventId ? String(existing.eventId) : null });
      }
      // Never reuse a nonce for a different or expired purchase. The client
      // retries once with a fresh key, then uses normal replacement rules.
      return NextResponse.json({ code: "CHECKOUT_NONCE_USED", message: "Esta tentativa já foi encerrada. Tente novamente." }, { status: 409 });
    }
    const open = await resolvePendingCheckout(scope.organizationId,mode,scope.userId,startedAt);
    if (open) return checkoutConflict(open.order,open.reviewMessage);
    if(plan.purchaseKind==="monthly" && !(intendedAction==="renew"&&purchaseContext==="renewal"&&!eventId)){
      const active=await SubscriptionDB.findOne({organizationId:scope.organizationId,revokedAt:null,expiresAt:{$gt:new Date()}}).lean();
      if(active)return NextResponse.json({code:"SUBSCRIPTION_ACTIVE",message:"Você já possui uma assinatura vigente."},{status:409});
    }
    const returnCredential = createCheckoutReturnToken();
    const order = await withDbTransaction(async session => {
      const buyerLock = await UserDB.updateOne({ _id: scope.userId, role: "organizer", active: true }, { $inc: { privacyGuard: 1 } }, { session });
      const organizationLock = await OrganizationDB.updateOne({ _id: scope.organizationId, active: true }, { $inc: { eventQuotaGuard: 1 } }, { session });
      if (buyerLock.matchedCount !== 1 || organizationLock.matchedCount !== 1) throw new Error("Checkout identity changed");
      return new CheckoutOrderDB({
      organizationId: scope.organizationId, buyerId: scope.userId, planId, nonce, mode, kind: plan.purchaseKind,
      planName: plan.name, amountCents: plan.priceCents, eventLimit: plan.maxActiveEvents, peoplePerEvent: plan.peoplePerEvent,
      periodDays: plan.periodDays, creditValidityDays, publicationPeriodDays,
      currency: "BRL", payerEmail: plan.purchaseKind === "monthly" ? monthlyPayerEmail : productionBuyerEmail,
      eventId: eventId ?? null,
      purchaseContext: purchaseContext ?? (eventId ? "publication" : plan.purchaseKind === "package" ? "credits" : "subscription"),
      intendedAction: intendedAction ?? (eventId ? "publish" : "contract"),
      autoPublishRequested: autoPublishRequested === true && !localCoverPending,
      checkoutExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
      checkoutSlot: true,
      checkoutReturnTokenHash: returnCredential.hash,
      checkoutReturnTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      paymentState: "awaiting_payment",
      collectorId: connection.collectorId, checkoutState: "opening",
      ...(plan.purchaseKind === "monthly" ? { monthlySlot: true } : {}),
      }).save({ session });
    });
    openedOrder = String(order._id);
    const backUrl = connection.origin + `/api/organizador/checkout/${openedOrder}/retorno?return_token=${returnCredential.token}`;
    const endpoint = plan.purchaseKind === "monthly" ? "/preapproval" : "/checkout/preferences";
    const payload = plan.purchaseKind === "monthly" ? {
      reason: plan.name, payer_email: monthlyPayerEmail, external_reference: openedOrder, back_url: backUrl, status: "pending",
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: plan.priceCents / 100, currency_id: "BRL" },
    } : {
      external_reference: openedOrder,
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: order.checkoutExpiresAt!.toISOString(),
      items: [{ id: planId, title: plan.name, quantity: 1, unit_price: plan.priceCents / 100, currency_id: "BRL" }],
      back_urls: { success: backUrl, pending: backUrl, failure: backUrl },
      auto_return: "approved",
      notification_url: connection.origin + `/api/mercado-pago/webhook/${mode}?source_news=webhooks`,
    };
    const response = await mercadoPagoRequest(endpoint, connection.token, { method: "POST", body: JSON.stringify(payload) }, nonce);
    const result = methodResult.safeParse(await response.json().catch(() => null));
    if (!response.ok || !result.success) throw new Error("Checkout indisponível.");
    const rawUrl = connection.sandbox ? result.data.sandbox_init_point : result.data.init_point;
    const url = mercadoPagoCheckoutUrl(rawUrl ?? "");
    if (!url) {
      // Keep the provider ID even when it does not return a usable payment URL.
      await CheckoutOrderDB.updateOne({_id:order._id,checkoutState:"opening"},{$set:{providerResourceId:result.data.id}});
      throw new Error("Checkout Mercado Pago indisponível.");
    }
    const issued=await CheckoutOrderDB.updateOne({ _id: order._id, checkoutState: "opening", supersededAt:null, checkoutSlot:true },
      { $set: { checkoutUrl: url, providerResourceId: result.data.id, checkoutState: "ready" } });
    if(!issued.matchedCount){
      // A late provider response must never publish an old checkout link.
      await CheckoutOrderDB.updateOne({_id:order._id,providerResourceId:{$in:[null,""]}},{$set:{providerResourceId:result.data.id}});
      throw Error("Checkout was superseded before issuance");
    }
    return NextResponse.json({ url, orderId: openedOrder, eventId: eventId ?? null, paymentState: "awaiting_payment" }, { status: 201 });
  } catch (error) {
    if (openedOrder) await CheckoutOrderDB.updateOne({ _id: openedOrder, checkoutState: "opening" },
      { $set: { checkoutState: "uncertain", paymentState: "reconciliation_required" } }).catch(() => {});
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      if (conflictScope && conflictMode) {
        // A competing request owns the unique slot. Do not cancel it in the duplicate-key handler.
        const open = await CheckoutOrderDB.findOne(pendingCheckoutFilter(conflictScope.organizationId,conflictMode)).lean().catch(()=>null);
        if(open)return checkoutConflict(open,"Outra compra acabou de ser iniciada. Tente novamente em instantes.");
      }
      return NextResponse.json({ code: "CHECKOUT_CONFLICT", message: "Outra tentativa está sendo atualizada. Tente novamente em instantes." }, { status: 409 });
    }
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível abrir o checkout do Mercado Pago." }, { status: 502 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/checkout", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/checkout", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
