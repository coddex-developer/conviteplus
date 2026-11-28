
import type { ClientSession, Types } from "mongoose";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationDB from "@/models/OrganizationDB";

export class EventPlanLimitError extends Error {}

export async function lockOrganizationBilling(organizationId: string | Types.ObjectId, session: ClientSession) {
  const update = await OrganizationDB.updateOne({ _id: organizationId, active: true },
    { $inc: { eventQuotaGuard: 1 } }, { session });
  return update.matchedCount === 1;
}

export async function requireEventCapacity(organizationId: Types.ObjectId, session: ClientSession) {
  if (!(await lockOrganizationBilling(organizationId, session))) {
    throw new EventPlanLimitError("Organização indisponível.");
  }
  const subscription = await SubscriptionDB.findOne({ organizationId }).session(session).lean();
  if (!subscription) return;
  if (subscription.revokedAt || subscription.expiresAt.getTime() <= Date.now()) {
    throw new EventPlanLimitError("Regularize sua assinatura para criar ou restaurar eventos.");
  }
  const total = await EventDB.countDocuments({ organizationId, archivedAt: null }).session(session);
  if (total >= subscription.maxActiveEvents) throw new EventPlanLimitError("Sua organização atingiu o limite de eventos ativos do plano.");
}
