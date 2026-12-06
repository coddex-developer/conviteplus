import { createHash } from "node:crypto";
import type { BillingEntitlements } from "@/lib/billing";

/** Changes only when the authenticated organization's billing data changes. */
export function organizerBillingVersion(billing: BillingEntitlements) {
  return createHash("sha256").update(JSON.stringify({
    availableCredits: billing.availableCredits,
    creditOptions: billing.creditOptions,
    subscriptionStatus: billing.subscriptionStatus,
    subscription: billing.subscription,
    monthlyUsage: billing.monthlyUsage,
    publicationCreditCost: billing.publicationCreditCost,
  })).digest("hex");
}
