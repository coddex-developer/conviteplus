import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoActiveMode, mercadoPagoCheckoutOrigin, mercadoPagoCheckoutUrl, mercadoPagoRequest } from "@/lib/mercado-pago";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import PlanDB from "@/models/PlanDB";
import UserDB from "@/models/UserDB";
import EventDB from "@/models/EventDB";
import mongoose from "mongoose";
import { countEventPeople, getBillingEntitlements } from "@/lib/billing";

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

export async function GET(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const eventId = request.nextUrl.searchParams.get("eventId");
    if (eventId && !/^[a-f0-9]{24}$/i.test(eventId)) {
      return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento inválido." }, { status: 400 });
    }
    const mode = mercadoPagoActiveMode();
    const [buyer, entitlements, offers] = await Promise.all([
      UserDB.findById(scope.userId).select("login active role").lean(),
      eventId
        ? getBillingEntitlements(scope.organizationId, new mongoose.Types.ObjectId(eventId))
        : getBillingEntitlements(scope.organizationId),
      PlanDB.find({ available: true, purchaseKind: { $in: ["monthly", "package"] }, peoplePerEvent: { $gt: 0 }, priceCents: { $gt: 0 } })
        .sort({ purchaseKind: 1, priceCents: 1 }).lean(),
    ]);
    if (!buyer || !buyer.active || buyer.role !== "organizer") return organizerAuthorizationError();
    if (eventId) {
      const event = await EventDB.findOne({ _id: eventId, organizationId: scope.organizationId, archivedAt: null })
        .select("_id eventName image dateOfEvent timeOfEvent addressOfEvent city state published")
        .lean();
      if (!event) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento não encontrado." }, { status: 404 });
      return NextResponse.json({
        mode,
        entitlements,
        event: {
          id: String(event._id),
          eventName: event.eventName,
          image: event.image,
          dateOfEvent: event.dateOfEvent,
          timeOfEvent: event.timeOfEvent,
          addressOfEvent: event.addressOfEvent,
          city: event.city,
          state: event.state,
          published: event.published !== false,
        },
        offers: offers.map((offer) => ({
          id: String(offer._id),
          name: offer.name,
          description: offer.description,
          purchaseKind: offer.purchaseKind,
          priceCents: offer.priceCents,
          periodDays: offer.periodDays,
          creditValidityDays: offer.creditValidityDays ?? offer.periodDays,
          publicationPeriodDays: offer.publicationPeriodDays ?? 30,
          maxActiveEvents: offer.maxActiveEvents,
          peoplePerEvent: offer.peoplePerEvent,
        })),
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({
      mode,
      entitlements,
      offers: offers.map((offer) => ({
        id: String(offer._id),
        name: offer.name,
        description: offer.description,
        purchaseKind: offer.purchaseKind,
        priceCents: offer.priceCents,
        periodDays: offer.periodDays,
        creditValidityDays: offer.creditValidityDays ?? offer.periodDays,
        publicationPeriodDays: offer.publicationPeriodDays ?? 30,
        maxActiveEvents: offer.maxActiveEvents,
        peoplePerEvent: offer.peoplePerEvent,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Não foi possível consultar a elegibilidade financeira.", error);
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível consultar as ofertas." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let openedOrder: string | undefined;
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Oferta inválida." }, { status: 400 });
    const origin = mercadoPagoCheckoutOrigin();
    const mode = mercadoPagoActiveMode();
    const settings = await MercadoPagoSettingsDB.findOne({ mode }).select("+tokenEncrypted").lean();
    const token = decryptAdminSecret(settings?.tokenEncrypted);
    if (!settings || !token || !origin) return NextResponse.json({ message: "O checkout de teste ainda não está configurado." }, { status: 503 });

    const { planId, nonce, payerEmail, eventId, purchaseContext, intendedAction, autoPublishRequested } = parsed.data;
    const plan = await PlanDB.findOne({ _id: planId, available: true }).lean();
    if (!plan || (plan.purchaseKind !== "monthly" && plan.purchaseKind !== "package") || !plan.peoplePerEvent || plan.priceCents <= 0) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Oferta indisponível." }, { status: 404 });
    }
    const buyer = await UserDB.findById(scope.userId).select("login active role").lean();
    if (!buyer || !buyer.active || buyer.role !== "organizer") return organizerAuthorizationError();
    if (mode === "test" && plan.purchaseKind === "monthly" && (!settings.testSeller || !payerEmail)) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Use contas de vendedor e comprador de teste para homologar a assinatura." }, { status: 400 });
    }

    let peoplePerEvent = 0;
    if (eventId) {
      const event = await EventDB.findOne({ _id: eventId, organizationId: scope.organizationId, archivedAt: null })
        .select("_id eventName dateOfEvent timeOfEvent addressOfEvent city state published")
        .lean();
      if (!event) return NextResponse.json({ code: "EVENT_NOT_READY", message: "Evento não encontrado.", eventId }, { status: 404 });
      if (!event.eventName || !event.dateOfEvent || !event.timeOfEvent || !event.addressOfEvent || !event.city || !event.state) {
        return NextResponse.json({ code: "EVENT_NOT_READY", message: "Complete as informações do evento antes de contratar.", eventId }, { status: 409 });
      }
      if (event.published !== false) {
        return NextResponse.json({ code: "EVENT_ALREADY_PUBLISHED", message: "Este evento já está publicado.", eventId }, { status: 409 });
      }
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

    const creditValidityDays = plan.purchaseKind === "package" ? (plan.creditValidityDays ?? plan.periodDays) : 30;
    const publicationPeriodDays = plan.purchaseKind === "package" ? (plan.publicationPeriodDays ?? 30) : 30;
    await CheckoutOrderDB.init();
    const filter = { organizationId: scope.organizationId, nonce };
    const existing = await CheckoutOrderDB.findOne(filter).lean();
    if (existing) {
      if (String(existing.planId) !== planId || (eventId && String(existing.eventId ?? "") !== eventId)) {
        return NextResponse.json({ code: "CHECKOUT_ALREADY_OPEN", message: "Já existe um pedido em andamento diferente deste." }, { status: 409 });
      }
      if (existing.checkoutExpiresAt && existing.checkoutExpiresAt.getTime() <= Date.now() &&
        existing.paymentState !== "approved") {
        await CheckoutOrderDB.updateOne({ _id: existing._id }, { $set: { paymentState: "expired", checkoutState: "uncertain" } });
        return NextResponse.json({ code: "PAYMENT_PENDING", message: "Este checkout expirou. Inicie uma nova contratação.", orderId: String(existing._id) }, { status: 409 });
      }
      if (existing.checkoutUrl && existing.checkoutState === "ready") {
        return NextResponse.json({
          url: existing.checkoutUrl,
          orderId: String(existing._id),
          paymentState: existing.paymentState,
          eventId: existing.eventId ? String(existing.eventId) : null,
        });
      }
      return NextResponse.json({
        code: "PAYMENT_PENDING",
        message: "Este checkout está em processamento ou precisa de revisão.",
        orderId: String(existing._id),
        paymentState: existing.paymentState,
      }, { status: 409 });
    }
    const order = await CheckoutOrderDB.create({
      organizationId: scope.organizationId, buyerId: scope.userId, planId, nonce, mode, kind: plan.purchaseKind,
      planName: plan.name, amountCents: plan.priceCents, eventLimit: plan.maxActiveEvents, peoplePerEvent: plan.peoplePerEvent,
      periodDays: plan.periodDays, creditValidityDays, publicationPeriodDays,
      currency: "BRL", payerEmail: mode === "test" ? payerEmail : (buyer.login ?? payerEmail),
      eventId: eventId ?? null,
      purchaseContext: purchaseContext ?? (eventId ? "publication" : plan.purchaseKind === "package" ? "credits" : "subscription"),
      intendedAction: intendedAction ?? (eventId ? "publish" : "contract"),
      autoPublishRequested: autoPublishRequested === true,
      checkoutExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
      paymentState: "checkout_created",
      collectorId: settings.collectorId, checkoutState: "opening",
      ...(plan.purchaseKind === "monthly" ? { monthlySlot: true } : {}),
    });
    openedOrder = String(order._id);
    const backUrl = origin + "/organizador/checkout/" + openedOrder;
    const endpoint = plan.purchaseKind === "monthly" ? "/preapproval" : "/checkout/preferences";
    const payload = plan.purchaseKind === "monthly" ? {
      reason: plan.name, payer_email: mode === "test" ? payerEmail : buyer.login, external_reference: openedOrder, back_url: backUrl, status: "pending",
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: plan.priceCents / 100, currency_id: "BRL" },
    } : {
      external_reference: openedOrder,
      items: [{ id: planId, title: plan.name, quantity: 1, unit_price: plan.priceCents / 100, currency_id: "BRL" }],
      back_urls: { success: backUrl, pending: backUrl, failure: backUrl },
      notification_url: origin + `/api/mercado-pago/webhook/${mode}?source_news=webhooks`,
    };
    const response = await mercadoPagoRequest(endpoint, token, { method: "POST", body: JSON.stringify(payload) }, nonce);
    const result = methodResult.safeParse(await response.json().catch(() => null));
    if (!response.ok || !result.success) throw new Error("Checkout indisponível.");
    const rawUrl = mode === "test"
      ? (plan.purchaseKind === "package" ? result.data.sandbox_init_point : result.data.init_point)
      : result.data.init_point;
    const url = mercadoPagoCheckoutUrl(rawUrl ?? "");
    if (!url) throw new Error("Checkout Mercado Pago indisponível.");
    await CheckoutOrderDB.updateOne({ _id: order._id, checkoutState: "opening" },
      { $set: { checkoutUrl: url, providerResourceId: result.data.id, checkoutState: "ready", paymentState: "awaiting_payment" } });
    return NextResponse.json({ url, orderId: openedOrder, eventId: eventId ?? null, paymentState: "awaiting_payment" }, { status: 201 });
  } catch (error) {
    if (openedOrder) await CheckoutOrderDB.updateOne({ _id: openedOrder, checkoutState: "opening" },
      { $set: { checkoutState: "uncertain", paymentState: "reconciliation_required" } }).catch(() => {});
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Já existe um checkout aberto ou uma assinatura de teste para a organização." }, { status: 409 });
    }
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível abrir o checkout do Mercado Pago." }, { status: 502 });
  }
}
