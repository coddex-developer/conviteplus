import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoActiveMode, mercadoPagoCheckoutOrigin, mercadoPagoCheckoutUrl, mercadoPagoRequest } from "@/lib/mercado-pago";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import PlanDB from "@/models/PlanDB";
import UserDB from "@/models/UserDB";

const bodySchema = z.object({ planId: z.string().regex(/^[a-f0-9]{24}$/i), nonce: z.uuid(), payerEmail: z.email().max(254).optional() }).strict();
const methodResult = z.object({ id: z.string().min(1).max(150), init_point: z.string().optional(), sandbox_init_point: z.string().optional() });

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

    const { planId, nonce, payerEmail } = parsed.data;
    const plan = await PlanDB.findOne({ _id: planId, available: true }).lean();
    if (!plan || (plan.purchaseKind !== "monthly" && plan.purchaseKind !== "package") || !plan.peoplePerEvent || plan.priceCents <= 0) {
      return NextResponse.json({ message: "Oferta indisponível." }, { status: 404 });
    }
    if (mode === "test" && plan.purchaseKind === "monthly" && (!settings.testSeller || !payerEmail)) {
      return NextResponse.json({ message: "Use contas de vendedor e comprador de teste para homologar a assinatura." }, { status: 400 });
    }
    if (!(await UserDB.exists({ _id: scope.userId, active: true, role: "organizer" }))) return organizerAuthorizationError();
    await CheckoutOrderDB.init();
    const filter = { organizationId: scope.organizationId, nonce };
    const existing = await CheckoutOrderDB.findOne(filter).lean();
    if (existing) {
      if (String(existing.planId) !== planId || !existing.checkoutUrl || existing.checkoutState !== "ready") {
        return NextResponse.json({ message: "Este checkout está em processamento ou precisa de revisão." }, { status: 409 });
      }
      return NextResponse.json({ url: existing.checkoutUrl });
    }
    const order = await CheckoutOrderDB.create({
      organizationId: scope.organizationId, buyerId: scope.userId, planId, nonce, mode, kind: plan.purchaseKind,
      planName: plan.name, amountCents: plan.priceCents, eventLimit: plan.maxActiveEvents, peoplePerEvent: plan.peoplePerEvent,
      periodDays: plan.periodDays, collectorId: settings.collectorId, checkoutState: "opening",
      ...(plan.purchaseKind === "monthly" ? { monthlySlot: true } : {}),
    });
    openedOrder = String(order._id);
    const backUrl = origin + "/organizador/assinatura?pedido=" + openedOrder;
    const endpoint = plan.purchaseKind === "monthly" ? "/preapproval" : "/checkout/preferences";
    const payload = plan.purchaseKind === "monthly" ? {
      reason: plan.name, payer_email: payerEmail, external_reference: openedOrder, back_url: backUrl, status: "pending",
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
      { $set: { checkoutUrl: url, providerResourceId: result.data.id, checkoutState: "ready" } });
    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    if (openedOrder) await CheckoutOrderDB.updateOne({ _id: openedOrder, checkoutState: "opening" },
      { $set: { checkoutState: "uncertain" } }).catch(() => {});
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Já existe um checkout aberto ou uma assinatura de teste para a organização." }, { status: 409 });
    }
    return NextResponse.json({ message: "Não foi possível abrir o checkout de teste." }, { status: 502 });
  }
}
