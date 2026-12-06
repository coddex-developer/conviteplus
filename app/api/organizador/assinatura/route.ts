import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoActiveMode, mercadoPagoRequest } from "@/lib/mercado-pago";
import SubscriptionDB from "@/models/SubscriptionDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import PlanDB from "@/models/PlanDB";

const subscriptionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    reason: z.string().trim().min(3).max(300),
    nonce: z.uuid(),
  }).strict(),
  z.object({
    action: z.literal("change_plan"),
    planId: z.string().regex(/^[a-f0-9]{24}$/i),
    reason: z.string().trim().min(3).max(300),
    nonce: z.uuid(),
  }).strict(),
]);

export async function GET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const subscription = await SubscriptionDB.findOne({ organizationId: scope.organizationId }).lean();
  return NextResponse.json({
    subscription: subscription ? {
      planName: subscription.planName,
      status: subscription.status,
      expiresAt: subscription.expiresAt,
      priceCents: subscription.priceCents,
      maxActiveEvents: subscription.maxActiveEvents,
      peoplePerEvent: subscription.peoplePerEvent,
      cancellationScheduledAt: subscription.cancellationScheduledAt,
      pendingPlanName: subscription.pendingPlanName,
      pendingChangeEffectiveAt: subscription.pendingChangeEffectiveAt,
    } : null,
  });
}

export async function PATCH(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Confira os dados do cancelamento." }, { status: 400 });
    }
    const subscription = await SubscriptionDB.findOne({ organizationId: scope.organizationId });
    if (!subscription || subscription.revokedAt || subscription.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ code: "SUBSCRIPTION_EXPIRED", message: "Não há uma assinatura ativa para cancelar." }, { status: 409 });
    }

    if (parsed.data.action === "change_plan") {
      const plan = await PlanDB.findOne({
        _id: parsed.data.planId,
        available: true,
        purchaseKind: "monthly",
        peoplePerEvent: { $gt: 0 },
        priceCents: { $gt: 0 },
      }).lean();
      if (!plan) {
        return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Plano mensal não disponível." }, { status: 404 });
      }
      await subscription.updateOne({
        $set: {
          pendingPlanId: plan._id,
          pendingPlanName: plan.name,
          pendingPriceCents: plan.priceCents,
          pendingMaxActiveEvents: plan.maxActiveEvents,
          pendingPeoplePerEvent: plan.peoplePerEvent,
          pendingChangeEffectiveAt: subscription.expiresAt,
        },
      });
      await BillingLedgerDB.create([{
        organizationId: scope.organizationId,
        kind: "subscription_cancelled",
        mode: await mercadoPagoActiveMode(),
        subscriptionId: subscription._id,
        state: "plan_change_scheduled",
        metadata: {
          reason: parsed.data.reason,
          pendingPlanId: plan._id,
          pendingPlanName: plan.name,
          effectiveAt: subscription.expiresAt,
        },
        actorId: scope.userId,
        actorRole: "organizer",
      }]);
      return NextResponse.json({
        changed: false,
        status: "plan_change_scheduled",
        effectiveAt: subscription.expiresAt,
        planName: plan.name,
      });
    }

    if (subscription.providerSubscriptionId) {
      const mode = await mercadoPagoActiveMode();
      const settings = await MercadoPagoSettingsDB.findOne({ mode }).select("+tokenEncrypted").lean();
      const token = decryptAdminSecret(settings?.tokenEncrypted);
      if (!settings || !token) {
        return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "O cancelamento está indisponível no momento." }, { status: 503 });
      }
      const response = await mercadoPagoRequest(
        `/preapproval/${encodeURIComponent(subscription.providerSubscriptionId)}`,
        token,
        { method: "PUT", body: JSON.stringify({ status: "cancelled" }) },
        parsed.data.nonce,
      );
      if (!response.ok) {
        return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível solicitar o cancelamento ao Mercado Pago." }, { status: 502 });
      }
    }

    await subscription.updateOne({
      $set: {
        status: "cancellation_scheduled",
        cancellationScheduledAt: new Date(),
        providerSubscriptionState: "cancelled",
        suspendedReason: null,
      },
    });
    await BillingLedgerDB.create([{
      organizationId: scope.organizationId,
      kind: "subscription_cancelled",
      mode: await mercadoPagoActiveMode(),
      subscriptionId: subscription._id,
      state: "cancellation_scheduled",
      metadata: { reason: parsed.data.reason, coverageUntil: subscription.expiresAt },
      actorId: scope.userId,
      actorRole: "organizer",
    }]);
    try {
      const {default:CheckoutChargeDB}=await import("@/models/CheckoutChargeDB");
      if(await CheckoutChargeDB.exists({organizationId:scope.organizationId,mode:"production",paidAt:subscription.startedAt,status:"approved"})){
        const {notifyOrganizationOwner}=await import("@/lib/notifications/triggers");
        await notifyOrganizationOwner("subscription_cancelled",scope.organizationId,{mode:"production",dedupeKey:`subscription_cancelled:${subscription._id}:${subscription.expiresAt.toISOString()}`,payload:{planName:subscription.planName,scheduled:true,expiresAt:subscription.expiresAt.toISOString()}});
        const {flushOutboxSoon}=await import("@/lib/notifications/flush");flushOutboxSoon(3);
      }
    } catch(error){console.error("Falha ao agendar aviso de cancelamento",error);}
    return NextResponse.json({
      cancelled: true,
      status: "cancellation_scheduled",
      coverageUntil: subscription.expiresAt,
    });
  } catch (error) {
    console.error("Não foi possível cancelar a assinatura.", error);
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível solicitar o cancelamento." }, { status: 500 });
  }
}
