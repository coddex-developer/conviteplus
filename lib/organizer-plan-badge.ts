import type { Types } from "mongoose";
import { getBillingEntitlements } from "@/lib/billing";
import PlanDB from "@/models/PlanDB";
import SubscriptionDB from "@/models/SubscriptionDB";

export type OrganizerPlanSummary = {
  active: boolean;
  planName: string | null;
  status: string;
  expiresAt: Date | null;
  renewsAt: Date | null;
  cancellationScheduled: boolean;
  maxActiveEvents: number | null;
  peoplePerEvent: number | null;
  availableCredits: number;
};

/** Nome vigente do plano no catálogo; usa o nome gravado na assinatura se o plano foi removido. */
export async function getOrganizerPlanSummary(organizationId: Types.ObjectId): Promise<OrganizerPlanSummary> {
  const [subscription, entitlements] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    getBillingEntitlements(organizationId),
  ]);
  const active = entitlements.subscriptionStatus === "active" || entitlements.subscriptionStatus === "cancellation_scheduled";
  if (!subscription || !active) {
    return {
      active: false, planName: null, status: entitlements.subscriptionStatus, expiresAt: null, renewsAt: null,
      cancellationScheduled: false, maxActiveEvents: null, peoplePerEvent: null, availableCredits: entitlements.availableCredits,
    };
  }
  const plan = await PlanDB.findById(subscription.planId).select("name").lean();
  const cancellationScheduled = entitlements.subscriptionStatus === "cancellation_scheduled";
  return {
    active: true,
    planName: plan?.name ?? subscription.planName,
    status: entitlements.subscriptionStatus,
    expiresAt: subscription.expiresAt,
    renewsAt: cancellationScheduled ? null : subscription.nextChargeAt ?? subscription.expiresAt,
    cancellationScheduled,
    maxActiveEvents: subscription.maxActiveEvents ?? null,
    peoplePerEvent: subscription.peoplePerEvent ?? null,
    availableCredits: entitlements.availableCredits,
  };
}
