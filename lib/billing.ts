
import type { ClientSession, Types } from "mongoose";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationDB from "@/models/OrganizationDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import RSVPDB from "@/models/RSVPDB";
import { Types as MongoTypes } from "mongoose";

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
  if (subscription && !subscription.revokedAt && subscription.expiresAt.getTime() > Date.now()) {
    const total = await EventDB.countDocuments({ organizationId, archivedAt: null }).session(session);
    if (total >= subscription.maxActiveEvents) {
      throw new EventPlanLimitError("Sua organização atingiu o limite de eventos ativos do plano.");
    }
    return;
  }

  const now = new Date();
  const activePackageCharges = await CheckoutChargeDB.find({
    organizationId,
    status: "approved",
    validUntil: { $gt: now },
    packageCreditGrant: { $gt: 0 },
  }).session(session).lean();
  const packageTotal = activePackageCharges.reduce(
    (total, charge) => total + charge.packageCreditGrant,
    0,
  );
  const activeEventCount = await EventDB.countDocuments({ organizationId, archivedAt: null }).session(session);

  const eventCapacity = packageTotal > 0 ? packageTotal : 1;
  if (activeEventCount >= eventCapacity) {
    throw new EventPlanLimitError("Publique o evento atual ou contrate um plano para criar outro evento.");
  }
}

export async function countEventPeople(eventId: Types.ObjectId | string, session: ClientSession, excluding?: Types.ObjectId) {
  const event = await EventDB.findById(eventId).select("guests").session(session).lean();
  const totals = await RSVPDB.aggregate<{ count: number }>([
      { $match: { eventId: new MongoTypes.ObjectId(String(eventId)), status: { $ne: "declined" }, ...(excluding ? { _id: { $ne: excluding } } : {}) } },
      { $group: { _id: null, count: { $sum: { $add: [1, { $cond: [{ $eq: ["$status", "confirmed"] }, { $ifNull: ["$companionCount", 0] }, 0] }] } } } },
    ]).session(session);
  return (event?.guests?.length ?? 0) + (totals[0]?.count ?? 0);
}

export async function requireGuestCapacity(eventId: Types.ObjectId | string, session: ClientSession, seats: number, excluding?: Types.ObjectId) {
  const event = await EventDB.findOneAndUpdate({ _id: eventId, archivedAt: null }, { $inc: { guestQuotaGuard: 1 } }, { session }).select("billingGrant");
  if (!event) throw new EventPlanLimitError("Evento indisponível.");
  if (seats > 0 && event.billingGrant && await countEventPeople(eventId, session, excluding) + seats > event.billingGrant.peoplePerEvent) {
    throw new EventPlanLimitError("Este evento atingiu o limite de pessoas, incluindo acompanhantes.");
  }
}

export async function publicationGrant(organizationId: Types.ObjectId, eventId: Types.ObjectId, session: ClientSession) {
  if (!(await lockOrganizationBilling(organizationId, session))) throw new EventPlanLimitError("Organização indisponível.");
  const active = { organizationId, status: "approved", validUntil: { $gt: new Date() } };
  const previous = await EventPublicationDB.findOne({ eventId, organizationId }).session(session).lean();
  await EventDB.updateOne({ _id: eventId }, { $inc: { guestQuotaGuard: 1 } }, { session });
  const people = await countEventPeople(eventId, session);
  if (previous?.kind === "package") {
    const paid = await CheckoutChargeDB.exists({ _id: previous.chargeId, organizationId, status: "approved", validUntil: { $gt: new Date() } }).session(session);
    if (!paid || people > previous.peoplePerEvent) throw new EventPlanLimitError("Confira o pagamento original e o limite de pessoas do evento.");
    return { kind: previous.kind, chargeId: previous.chargeId, peoplePerEvent: previous.peoplePerEvent };
  }
  const monthly = await CheckoutChargeDB.find({ ...active, monthlyEventLimit: { $gt: 0 }, peoplePerEvent: { $gte: people } })
    .sort({ monthlyEventLimit: -1, peoplePerEvent: -1 }).session(session).lean();
  const published = await EventDB.countDocuments({
    organizationId, archivedAt: null, published: true, "billingGrant.kind": "monthly", _id: { $ne: eventId },
  }).session(session);
  const plan = monthly.find((charge) => charge.monthlyEventLimit > published);
  const grant = plan ? { kind: "monthly" as const, chargeId: plan._id, peoplePerEvent: plan.peoplePerEvent } : undefined;
  if (!grant && !previous) {
    const packs = await CheckoutChargeDB.find({ ...active, packageCreditGrant: { $gt: 0 }, peoplePerEvent: { $gte: people } })
      .sort({ validUntil: 1, _id: 1 }).session(session).lean();
    for (const pack of packs) {
      const used = await EventPublicationDB.countDocuments({ chargeId: pack._id, kind: "package" }).session(session);
      if (used < pack.packageCreditGrant) {
        await new EventPublicationDB({ organizationId, eventId, kind: "package", chargeId: pack._id, peoplePerEvent: pack.peoplePerEvent }).save({ session });
        return { kind: "package" as const, chargeId: pack._id, peoplePerEvent: pack.peoplePerEvent };
      }
    }
  }
  if (!grant) throw new EventPlanLimitError("Escolha uma oferta com saldo e capacidade para publicar este convite.");
  if (!previous) await new EventPublicationDB({ organizationId, eventId, ...grant }).save({ session });
  return grant;
}

export async function isEventPublicationActive(
  event: {
    organizationId?: Types.ObjectId | null;
    billingGrant?: { kind: "package" | "monthly"; chargeId: Types.ObjectId; peoplePerEvent: number };
  },
) {
  if (!event.billingGrant || !event.organizationId) return true;
  const now = new Date();
  const charge = await CheckoutChargeDB.findOne({
    _id: event.billingGrant.chargeId,
    organizationId: event.organizationId,
    status: "approved",
    validUntil: { $gt: now },
  }).lean();
  if (!charge) return false;
  if (event.billingGrant.kind === "package") return charge.packageCreditGrant > 0;
  const subscription = await SubscriptionDB.findOne({ organizationId: event.organizationId }).lean();
  return !subscription?.revokedAt && !!subscription?.expiresAt && subscription.expiresAt.getTime() > now.getTime();
}
