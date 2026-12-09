import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoActiveMode, mercadoPagoRequest } from "@/lib/mercado-pago";
import SubscriptionDB from "@/models/SubscriptionDB";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import PlanDB from "@/models/PlanDB";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
import { isSellerOwner } from "@/lib/ticketing/marketplace";

const subscriptionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    reason: z.string().trim().min(3).max(300),
    nonce: z.uuid().toLowerCase(),
  }).strict(),
  z.object({
    action: z.literal("change_plan"),
    planId: z.string().regex(/^[a-f0-9]{24}$/i).toLowerCase(),
    reason: z.string().trim().min(3).max(300),
    nonce: z.uuid().toLowerCase(),
  }).strict(),
]);

async function handleGET(request: NextRequest) {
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

type OrganizerScope = NonNullable<Awaited<ReturnType<typeof getOrganizerScope>>>;
type SubscriptionCommand = z.infer<typeof subscriptionSchema>;

class SubscriptionCommandError extends Error {
  constructor(readonly code: string, message: string, readonly status = 409) { super(message); }
}

function commandHash(scope: OrganizerScope, input: SubscriptionCommand, mode: string) {
  // Canonical, bounded payload; no payment credentials or personal information is stored.
  return createHash("sha256").update(JSON.stringify({
    actorId: String(scope.userId), mode, action: input.action, reason: input.reason,
    planId: input.action === "change_plan" ? input.planId : null,
  })).digest("hex");
}

async function commandReceipt(scope: OrganizerScope, subscriptionId: Types.ObjectId, nonce: string, hash: string, session?: ClientSession) {
  const query = BillingLedgerDB.findOne({
    organizationId: scope.organizationId, subscriptionId,
    kind: "subscription_cancelled", "metadata.command": "subscription.change", "metadata.nonce": nonce,
  });
  const receipt = await (session ? query.session(session) : query).lean();
  if (!receipt) return null;
  const metadata = receipt.metadata as Record<string, unknown>;
  if (metadata.payloadHash !== hash) throw new SubscriptionCommandError("IDEMPOTENCY_CONFLICT", "Esta tentativa já foi usada com outros dados.");
  const response = metadata.response;
  if (!response || typeof response !== "object" || Array.isArray(response)) throw new Error("Invalid command receipt");
  return response as Record<string, unknown>;
}

async function handlePATCH(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!await isSellerOwner(scope)) return NextResponse.json({ code: "FORBIDDEN", message: "Somente o proprietário pode alterar a assinatura." }, { status: 403 });
    const proof = await requireOrganizerFinancialMfa(request, scope);
    if (proof instanceof NextResponse) return proof;
    const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Confira os dados do cancelamento.", issues: parsed.error.issues }, { status: 400 });
    }
    const input = parsed.data;
    const mode = await mercadoPagoActiveMode();
    const subscription = await SubscriptionDB.findOne({ organizationId: scope.organizationId }).lean();
    if (!subscription) throw new SubscriptionCommandError("SUBSCRIPTION_EXPIRED", "Não há uma assinatura ativa para cancelar.");
    const fingerprint = commandHash(scope, input, mode);
    const previous = await commandReceipt(scope, subscription._id, input.nonce, fingerprint);
    if (previous) return NextResponse.json(previous);
    if (subscription.revokedAt || subscription.expiresAt.getTime() <= Date.now()) {
      throw new SubscriptionCommandError("SUBSCRIPTION_EXPIRED", "Não há uma assinatura ativa para cancelar.");
    }

    // External effects stay outside the retryable transaction. Provider retries
    // use the same client nonce; an uncertain response never opens a new intent.
    if (input.action === "cancel" && subscription.providerSubscriptionId && subscription.providerSubscriptionState !== "cancelled") {
      const settings = await MercadoPagoSettingsDB.findOne({ mode }).select("+tokenEncrypted").lean();
      const token = decryptAdminSecret(settings?.tokenEncrypted);
      if (!settings || !token) {
        return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "O cancelamento está indisponível no momento." }, { status: 503 });
      }
      const response = await mercadoPagoRequest(
        `/preapproval/${encodeURIComponent(subscription.providerSubscriptionId)}`,
        token, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) }, input.nonce,
      );
      if (!response.ok) {
        return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível solicitar o cancelamento ao Mercado Pago." }, { status: 502 });
      }
    }

    const outcome = await withDbTransaction(async session => {
      const replay = await commandReceipt(scope, subscription._id, input.nonce, fingerprint, session);
      if (replay) return { replayed: true, response: replay };
      const current = await SubscriptionDB.findOne({ _id: subscription._id, organizationId: scope.organizationId }).session(session).lean();
      if (!current || current.revokedAt || current.expiresAt.getTime() <= Date.now()) {
        throw new SubscriptionCommandError("SUBSCRIPTION_EXPIRED", "Não há uma assinatura ativa para cancelar.");
      }
      if (input.action === "cancel" && current.providerSubscriptionId !== subscription.providerSubscriptionId) {
        throw new SubscriptionCommandError("SUBSCRIPTION_CHANGED", "A assinatura foi alterada. Atualize a página antes de continuar.");
      }
      let changes: Record<string, unknown>;
      let response: Record<string, unknown>;
      let state: string;
      let details: Record<string, unknown>;
      if (input.action === "change_plan") {
        const plan = await PlanDB.findOne({
          _id: input.planId, available: true, purchaseKind: "monthly",
          peoplePerEvent: { $gt: 0 }, priceCents: { $gt: 0 },
        }).session(session).lean();
        if (!plan) throw new SubscriptionCommandError("OFFER_UNAVAILABLE", "Plano mensal não disponível.", 404);
        changes = {
          pendingPlanId: plan._id, pendingPlanName: plan.name, pendingPriceCents: plan.priceCents,
          pendingMaxActiveEvents: plan.maxActiveEvents, pendingPeoplePerEvent: plan.peoplePerEvent,
          pendingChangeEffectiveAt: current.expiresAt,
        };
        state = "plan_change_scheduled";
        response = { changed: false, status: state, effectiveAt: current.expiresAt, planName: plan.name };
        details = { pendingPlanId: plan._id, pendingPlanName: plan.name, effectiveAt: current.expiresAt };
      } else {
        state = "cancellation_scheduled";
        changes = {
          status: state, cancellationScheduledAt: current.cancellationScheduledAt ?? new Date(),
          providerSubscriptionState: "cancelled", suspendedReason: null,
        };
        response = { cancelled: true, status: state, coverageUntil: current.expiresAt };
        details = { coverageUntil: current.expiresAt };
      }
      // A real write serializes concurrent commands on the subscription. MongoDB
      // retries conflicting transactions, which then observe the committed receipt.
      const saved = await SubscriptionDB.updateOne({ _id: current._id, organizationId: scope.organizationId }, {
        $set: changes, $inc: { __v: 1 },
      }, { session });
      if (saved.matchedCount !== 1) throw new SubscriptionCommandError("SUBSCRIPTION_CHANGED", "A assinatura foi alterada. Atualize a página antes de continuar.");
      await BillingLedgerDB.create([{
        organizationId: scope.organizationId, kind: "subscription_cancelled", mode,
        subscriptionId: current._id, state, actorId: scope.userId, actorRole: "organizer",
        metadata: { reason: input.reason, ...details, command: "subscription.change", nonce: input.nonce, payloadHash: fingerprint, response },
      }], { session });
      return { replayed: false, response };
    });

    if (!outcome.replayed && input.action === "cancel") {
      try {
        const { default: CheckoutChargeDB } = await import("@/models/CheckoutChargeDB");
        if (await CheckoutChargeDB.exists({ organizationId: scope.organizationId, mode: "production", paidAt: subscription.startedAt, status: "approved" })) {
          const { notifyOrganizationOwner } = await import("@/lib/notifications/triggers");
          await notifyOrganizationOwner("subscription_cancelled", scope.organizationId, {
            mode: "production", dedupeKey: `subscription_cancelled:${subscription._id}:${subscription.expiresAt.toISOString()}`,
            payload: { planName: subscription.planName, scheduled: true, expiresAt: subscription.expiresAt.toISOString() },
          });
          const { flushOutboxSoon } = await import("@/lib/notifications/flush"); flushOutboxSoon(3);
        }
      } catch { logApiError("subscription cancellation notification"); }
    }
    return NextResponse.json(outcome.response);
  } catch (error) {
    if (error instanceof SubscriptionCommandError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    logApiError("subscription command");
    return NextResponse.json({ code: "OFFER_UNAVAILABLE", message: "Não foi possível solicitar o cancelamento." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/assinatura", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/assinatura", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePATCH);
