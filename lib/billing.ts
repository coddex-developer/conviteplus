
import type { ClientSession, Types } from "mongoose";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationDB from "@/models/OrganizationDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import RSVPDB from "@/models/RSVPDB";
import { Types as MongoTypes } from "mongoose";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { getPublicationCreditCost } from "@/lib/admin-settings";
import { creditPublicationExpiry, creditPublicationWithinValidity } from "@/lib/credit-publication-validity";

export type BillingErrorCode =
  | "PLAN_REQUIRED"
  | "NO_PUBLICATION_CREDITS"
  | "PLAN_LIMIT_REACHED"
  | "SUBSCRIPTION_EXPIRED"
  | "SUBSCRIPTION_PAST_DUE"
  | "GUEST_LIMIT_EXCEEDED"
  | "PUBLICATION_EXPIRED"
  | "EVENT_NOT_READY"
  | "EVENT_ALREADY_PUBLISHED"
  | "PUBLICATION_ALLOWED"
  | "FREE_DRAFT_LIMIT_REACHED"
  | "OFFER_UNAVAILABLE"
  | "CHECKOUT_ALREADY_OPEN"
  | "PUBLICATION_COST_CHANGED";

export class BillingError extends Error {
  code: BillingErrorCode;
  status: number;
  details: Record<string, unknown>;

  constructor(code: BillingErrorCode, message: string, status = 409, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "BillingError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class EventPlanLimitError extends BillingError {
  constructor(message: string, code: BillingErrorCode = "PLAN_LIMIT_REACHED", status = 409, details: Record<string, unknown> = {}) {
    super(code, message, status, details);
  }
}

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
    return;
  }

  const rawLimit = Number(process.env.CONVITEPLUS_FREE_DRAFT_LIMIT ?? "1");
  const draftLimit = Number.isInteger(rawLimit) && rawLimit >= 1 ? rawLimit : 1;
  const draftFilter = {
    organizationId,
    archivedAt: null,
    ticketingMode: { $ne: true },
    published: false,
    billingGrant: null,
  };
  const draftCount = await EventDB.countDocuments(draftFilter).session(session);
  if (draftCount < draftLimit) return;

  // The free draft limit must not prevent a credit customer from reaching
  // the publication confirmation. This is a read-only eligibility check;
  // only activateEventPublication can consume credits.
  const publicationCreditCost = await getPublicationCreditCost(session);
  const credit = await getAvailablePublicationCredits(organizationId, 0, session);
  if (credit.available >= publicationCreditCost) return;

  const drafts = await EventDB.find(draftFilter).select("_id eventName dateOfEvent")
    .sort({ _id: -1 }).limit(5).session(session).lean();
  throw new EventPlanLimitError(
    "Você atingiu o limite de rascunhos gratuitos e não possui créditos suficientes para liberar uma nova criação. Continue um rascunho salvo ou adicione créditos.",
    "FREE_DRAFT_LIMIT_REACHED",
    409,
    {
      availableCredits: credit.available,
      publicationCreditCost,
      draftCount,
      draftLimit,
      existingDrafts: drafts.map(event => ({ id: String(event._id), eventName: event.eventName, dateOfEvent: event.dateOfEvent })),
    },
  );
}

export async function countEventPeople(eventId: Types.ObjectId | string, session?: ClientSession, excluding?: Types.ObjectId) {
  const eventQuery = EventDB.findById(eventId).select("guests ticketingMode");
  const event = session ? await eventQuery.session(session).lean() : await eventQuery.lean();
  const aggregation = RSVPDB.aggregate<{ count: number }>([
      { $match: { eventId: new MongoTypes.ObjectId(String(eventId)), status: { $ne: "declined" }, ...(excluding ? { _id: { $ne: excluding } } : {}) } },
      { $group: { _id: null, count: { $sum: { $add: [1, { $cond: [{ $eq: ["$status", "confirmed"] }, { $ifNull: ["$companionCount", 0] }, 0] }] } } } },
    ]);
  const totals = session ? await aggregation.session(session) : await aggregation;
  let ticketSeats = 0;
  if (event?.ticketingMode) {
    const { default: Config } = await import("@/models/EventTicketConfigDB");
    const query = Config.findOne({ eventId }).select("allocated");
    const config = session ? await query.session(session).lean() : await query.lean();
    ticketSeats = config?.allocated ?? 0;
  }
  return (event?.guests?.length ?? 0) + (totals[0]?.count ?? 0) + ticketSeats;
}

export async function requireGuestCapacity(eventId: Types.ObjectId | string, session: ClientSession, seats: number, excluding?: Types.ObjectId) {
  const event = await EventDB.findOneAndUpdate({ _id: eventId, archivedAt: null, published: true }, { $inc: { guestQuotaGuard: 1 } }, { session })
    .select("organizationId billingGrant published ticketingMode");
  if (!event) throw new EventPlanLimitError("Evento indisponível.");
  if (event.ticketingMode) throw new EventPlanLimitError("Este evento usa ingressos. A lista tradicional está desativada.");
  if (!(await isEventPublicationActive(event))) {
    throw new EventPlanLimitError(
      "A publicação deste evento está indisponível.",
      "PUBLICATION_EXPIRED",
      409,
    );
  }
  if (seats > 0 && event.billingGrant && await countEventPeople(eventId, session, excluding) + seats > event.billingGrant.peoplePerEvent) {
    throw new EventPlanLimitError("Este evento atingiu o limite de pessoas, incluindo acompanhantes.");
  }
}

export type PublicationGrant = {
  kind: "package" | "monthly";
  chargeId: Types.ObjectId;
  peoplePerEvent: number;
  mode: "test" | "production";
  status: "active";
  validUntil: Date | null;
  subscriptionId?: Types.ObjectId;
  creditChargeId?: Types.ObjectId;
  activatedAt: Date;
};

export type AvailableCredit = {
  chargeId: Types.ObjectId;
  available: number;
  peoplePerEvent: number;
  validUntil: Date | null;
};

export type BillingEntitlements = {
  code: BillingErrorCode;
  message: string;
  publicationAllowed: boolean;
  existingPublicationRight?: boolean;
  benefitKind: "monthly" | "package" | null;
  subscriptionStatus: "inactive" | "pending" | "active" | "past_due" | "cancellation_scheduled" | "cancelled" | "expired" | "suspended";
  subscription: {
    planName?: string;
    expiresAt?: Date;
    maxActiveEvents?: number | null;
    peoplePerEvent?: number;
  } | null;
  availableCredits: number;
  creditOptions: AvailableCredit[];
  monthlyUsage: { used: number; limit: number | null };
  currentPeopleCapacity: number;
  requiredPeopleCapacity: number;
  publicationCreditCost: number;
  eventId: string | null;
};

export async function getAvailablePublicationCredits(
  organizationId: Types.ObjectId,
  requiredPeople = 0,
  session?: ClientSession,
) {
  const mode = await mercadoPagoActiveMode();
  const query = CheckoutChargeDB.find({
    organizationId,
    mode,
    status: "approved",
    packageCreditGrant: { $gt: 0 },
    peoplePerEvent: { $gte: requiredPeople },
  }).sort({ validUntil: 1, _id: 1 });
  const charges = session ? await query.session(session).lean() : await query.lean();
  const options: AvailableCredit[] = [];
  let available = 0;
  for (const charge of charges) {
    const used = await consumedPublicationCredits(organizationId, charge._id, session);
    const remaining = Math.max(0, charge.packageCreditGrant - used);
    if (remaining > 0) {
      available += remaining;
      options.push({
        chargeId: charge._id,
        available: remaining,
        peoplePerEvent: charge.peoplePerEvent,
        validUntil: null,
      });
    }
  }
  return { available, options, mode };
}

async function consumedPublicationCredits(
  organizationId: Types.ObjectId,
  chargeId: Types.ObjectId,
  session?: ClientSession,
) {
  const query = EventPublicationDB.find({
    organizationId,
    $or: [
      { creditChargeId: chargeId },
      { chargeId },
      { "creditAllocations.creditChargeId": chargeId },
      { "priorCreditAllocations.creditChargeId": chargeId },
    ],
  }).select("kind status chargeId creditChargeId creditsConsumed creditAllocations priorCreditAllocations");
  const rows = session ? await query.session(session).lean() : await query.lean();
  return rows.reduce((used, row) => {
    const historical = (row.priorCreditAllocations ?? []).reduce(
      (total, allocation) => total + (String(allocation.creditChargeId) === String(chargeId) ? allocation.credits : 0), 0,
    );
    if (row.kind !== "package" || row.status === "revoked") return used + historical;
    const allocations = row.creditAllocations ?? [];
    if (allocations.length) {
      return used + historical + allocations.reduce(
        (total, allocation) =>
          String(allocation.creditChargeId) === String(chargeId)
            ? total + allocation.credits
            : total,
        0,
      );
    }
    const direct = String(row.creditChargeId ?? row.chargeId) === String(chargeId);
    return used + historical + (direct ? row.creditsConsumed ?? 1 : 0);
  }, 0);
}

export async function getBillingEntitlements(
  organizationId: Types.ObjectId,
  eventId?: Types.ObjectId | null,
): Promise<BillingEntitlements> {
  const now = new Date();
  // Independent reads only: the transaction that authorizes publication remains unchanged.
  const [mode, subscription, event, publicationCreditCost, monthlyUsed] = await Promise.all([
    mercadoPagoActiveMode(),
    SubscriptionDB.findOne({ organizationId }).lean(),
    eventId ? EventDB.findById(eventId).select("organizationId guests published archivedAt billingGrant ticketingMode").lean() : Promise.resolve(null),
    getPublicationCreditCost(),
    EventDB.countDocuments({
      organizationId,
      archivedAt: null,
      published: true,
      ticketingMode: { $ne: true },
      "billingGrant.kind": "monthly",
    }),
  ]);
  let subscriptionStatus: BillingEntitlements["subscriptionStatus"] = "inactive";
  if (subscription) {
    if (subscription.revokedAt) subscriptionStatus = "cancelled";
    else if (subscription.expiresAt.getTime() <= now.getTime()) subscriptionStatus = "expired";
    else if (subscription.status === "past_due" || subscription.pastDueAt) subscriptionStatus = "past_due";
    else if (subscription.status === "cancellation_scheduled" || subscription.cancellationScheduledAt) subscriptionStatus = "cancellation_scheduled";
    else subscriptionStatus = "active";
  }

  let currentPeopleCapacity = 0;
  if (event && String(event.organizationId) === String(organizationId)) {
    currentPeopleCapacity = await countEventPeople(eventId!);
    if (event.ticketingMode) {
      const { default: Config } = await import("@/models/EventTicketConfigDB");
      const config = await Config.findOne({ eventId }).select("capacity").lean();
      currentPeopleCapacity = Math.max(currentPeopleCapacity, config?.capacity ?? 0);
    }
  }
  const people = currentPeopleCapacity;
  const credit = await getAvailablePublicationCredits(organizationId, people);
  const monthlyLimit = subscriptionStatus === "active" || subscriptionStatus === "cancellation_scheduled"
    ? (subscription?.maxActiveEvents === null ? null : subscription?.maxActiveEvents ?? 0)
    : 0;
  let existingRight = false;
  if (eventId && event?.published) {
    const publication = await EventPublicationDB.findOne({ organizationId, eventId }).lean();
    if (publication?.status === "active") {
      if (publication.kind === "package") {
        const charge = await CheckoutChargeDB.findOne({
          _id: publication.creditChargeId ?? publication.chargeId,
          organizationId,
          mode,
          status: "approved",
        }).lean();
        existingRight = Boolean(charge) && creditPublicationWithinValidity(publication.validUntil, now.getTime());
      } else {
        existingRight = (subscriptionStatus === "active" || subscriptionStatus === "cancellation_scheduled") &&
          Boolean(subscription && subscription.expiresAt > now);
      }
    }
  }

  if (existingRight) {
    return {
      code: "PUBLICATION_ALLOWED",
      message: "Este evento já possui um direito de publicação válido.",
      publicationAllowed: true,
      existingPublicationRight: true,
      benefitKind: event?.billingGrant?.kind ?? null,
      subscriptionStatus,
      subscription: subscription ? {
        planName: subscription.planName,
        expiresAt: subscription.expiresAt,
        maxActiveEvents: subscription.maxActiveEvents,
        peoplePerEvent: subscription.peoplePerEvent,
      } : null,
      availableCredits: credit.available,
      creditOptions: credit.options,
      monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
      currentPeopleCapacity: people,
      requiredPeopleCapacity: event?.billingGrant?.peoplePerEvent ?? people,
      publicationCreditCost,
      eventId: eventId ? String(eventId) : null,
    };
  }

  if (subscriptionStatus === "active" || subscriptionStatus === "cancellation_scheduled") {
    const requiredCapacity = people;
    const peopleCapacity = subscription?.peoplePerEvent ?? 0;
    if (requiredCapacity > peopleCapacity) {
      return {
        code: "GUEST_LIMIT_EXCEEDED",
        message: "O plano atual não comporta a quantidade de pessoas deste evento.",
        publicationAllowed: false,
        benefitKind: null,
        subscriptionStatus,
        subscription: { planName: subscription?.planName, expiresAt: subscription?.expiresAt, maxActiveEvents: subscription?.maxActiveEvents, peoplePerEvent: subscription?.peoplePerEvent },
        availableCredits: credit.available,
        creditOptions: credit.options,
        monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
        currentPeopleCapacity: people,
        requiredPeopleCapacity: requiredCapacity,
        publicationCreditCost,
        eventId: eventId ? String(eventId) : null,
      };
    }
    if (monthlyLimit === null || monthlyUsed < monthlyLimit) {
      return {
        code: "PUBLICATION_ALLOWED",
        message: "Sua assinatura possui uma vaga disponível para publicar este convite.",
        publicationAllowed: true,
        benefitKind: "monthly",
        subscriptionStatus,
        subscription: { planName: subscription?.planName, expiresAt: subscription?.expiresAt, maxActiveEvents: subscription?.maxActiveEvents, peoplePerEvent: subscription?.peoplePerEvent },
        availableCredits: credit.available,
        creditOptions: credit.options,
        monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
        currentPeopleCapacity: people,
        requiredPeopleCapacity: people,
        publicationCreditCost,
        eventId: eventId ? String(eventId) : null,
      };
    }
    return {
      code: "PLAN_LIMIT_REACHED",
      message: "Sua assinatura atingiu o limite de eventos ativos. Seus créditos avulsos foram preservados.",
      publicationAllowed: false,
      benefitKind: null,
      subscriptionStatus,
      subscription: { planName: subscription?.planName, expiresAt: subscription?.expiresAt, maxActiveEvents: subscription?.maxActiveEvents, peoplePerEvent: subscription?.peoplePerEvent },
      availableCredits: credit.available,
      creditOptions: credit.options,
      monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
      currentPeopleCapacity: people,
      requiredPeopleCapacity: people,
      publicationCreditCost,
      eventId: eventId ? String(eventId) : null,
    };
  }

  if (credit.available >= publicationCreditCost) {
    return {
      code: "PUBLICATION_ALLOWED",
      message: "Você possui créditos avulsos disponíveis.",
      publicationAllowed: true,
      benefitKind: "package",
      subscriptionStatus,
      subscription: subscription ? { planName: subscription.planName, expiresAt: subscription.expiresAt, maxActiveEvents: subscription.maxActiveEvents, peoplePerEvent: subscription.peoplePerEvent } : null,
      availableCredits: credit.available,
      creditOptions: credit.options,
      monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
      currentPeopleCapacity: people,
      requiredPeopleCapacity: people,
      publicationCreditCost,
      eventId: eventId ? String(eventId) : null,
    };
  }

  const code: BillingErrorCode = subscriptionStatus === "past_due"
    ? "SUBSCRIPTION_PAST_DUE"
    : subscriptionStatus === "expired"
      ? "SUBSCRIPTION_EXPIRED"
      : "PLAN_REQUIRED";
  return {
    code,
    message: code === "SUBSCRIPTION_PAST_DUE"
      ? "Regularize sua assinatura para continuar publicando."
      : code === "SUBSCRIPTION_EXPIRED"
        ? "Sua assinatura terminou. Contrate um plano ou compre uma publicação avulsa."
        : "Escolha uma publicação avulsa, um pacote ou um plano mensal.",
    publicationAllowed: false,
    benefitKind: null,
    subscriptionStatus,
    subscription: subscription ? { planName: subscription.planName, expiresAt: subscription.expiresAt, maxActiveEvents: subscription.maxActiveEvents, peoplePerEvent: subscription.peoplePerEvent } : null,
    availableCredits: credit.available,
    creditOptions: credit.options,
    monthlyUsage: { used: monthlyUsed, limit: monthlyLimit },
    currentPeopleCapacity: people,
    requiredPeopleCapacity: people,
    publicationCreditCost,
    eventId: eventId ? String(eventId) : null,
  };
}

export async function activateEventPublication(
  organizationId: Types.ObjectId,
  eventId: Types.ObjectId,
  session: ClientSession,
  preferredKind?: "monthly" | "package",
  expectedPublicationCreditCost?: number,
): Promise<PublicationGrant> {
  if (!(await lockOrganizationBilling(organizationId, session))) {
    throw new EventPlanLimitError("Organização indisponível.");
  }

  const mode = await mercadoPagoActiveMode();
  const now = new Date();
  const event = await EventDB.findOne({ _id: eventId, organizationId, archivedAt: null }).session(session);
  if (!event) throw new EventPlanLimitError("Evento não encontrado.", "EVENT_NOT_READY", 404);
  if (event.ticketingMode) throw new EventPlanLimitError("Publique pelo gerenciamento de ingressos.", "EVENT_NOT_READY", 409);
  if (event.localCoverPending) throw new EventPlanLimitError("Finalize a imagem local no estúdio antes de publicar.", "EVENT_NOT_READY", 409);
  if (!event.eventName || !event.dateOfEvent || !event.timeOfEvent || !event.addressOfEvent || !event.city || !event.state) {
    throw new EventPlanLimitError("Complete as informações do evento antes de publicar.", "EVENT_NOT_READY", 400);
  }

  await EventDB.updateOne({ _id: eventId }, { $inc: { guestQuotaGuard: 1 } }, { session });
  const people = await countEventPeople(eventId, session);
  if (event.billingGrant?.peoplePerEvent && people > event.billingGrant.peoplePerEvent) {
    throw new EventPlanLimitError(
      "A quantidade atual de pessoas excede a capacidade deste direito de publicação.",
      "GUEST_LIMIT_EXCEEDED",
      409,
      { currentPeopleCapacity: people, requiredPeopleCapacity: event.billingGrant.peoplePerEvent },
    );
  }

  const previous = await EventPublicationDB.findOne({ eventId, organizationId }).session(session).lean();
  if (event.published && previous?.status === "active") {
    if (previous.kind === "package") {
      const chargeId = previous.creditChargeId ?? previous.chargeId;
      const charge = await CheckoutChargeDB.findOne({
        _id: chargeId,
        organizationId,
        mode,
        status: "approved",
      }).session(session).lean();
      if (charge && people <= previous.peoplePerEvent && creditPublicationWithinValidity(previous.validUntil, now.getTime())) {
        const validUntil = previous.validUntil ?? null;
        {
          return {
            kind: "package",
            chargeId: previous.chargeId,
            peoplePerEvent: previous.peoplePerEvent,
            mode,
            status: "active",
            validUntil,
            creditChargeId: chargeId,
            activatedAt: previous.activatedAt ?? previous.createdAt ?? now,
          };
        }
      }
    } else {
      const subscription = await SubscriptionDB.findOne({ organizationId }).session(session).lean();
      if (subscription &&
        !subscription.revokedAt &&
        subscription.expiresAt.getTime() > now.getTime() &&
        people <= (subscription.peoplePerEvent ?? previous.peoplePerEvent)) {
        return {
          kind: "monthly",
          chargeId: previous.chargeId,
          peoplePerEvent: previous.peoplePerEvent,
          mode,
          status: "active",
          validUntil: subscription.expiresAt,
          subscriptionId: subscription._id,
          activatedAt: previous.activatedAt ?? previous.createdAt ?? now,
        };
      }
    }
  }

  const subscription = await SubscriptionDB.findOne({ organizationId }).session(session).lean();
  // Keep every earlier debit when the single current publication record is replaced.
  const priorCreditAllocations: { creditChargeId: Types.ObjectId; credits: number }[] = [...(previous?.priorCreditAllocations ?? [])];
  if (previous?.kind === "package" && previous.status !== "revoked") {
    if (previous.creditAllocations?.length) priorCreditAllocations.push(...previous.creditAllocations);
    else priorCreditAllocations.push({ creditChargeId: previous.creditChargeId ?? previous.chargeId, credits: previous.creditsConsumed ?? 1 });
  }
  const subscriptionActive = Boolean(
    subscription &&
    !subscription.revokedAt &&
    subscription.expiresAt.getTime() > now.getTime() &&
    subscription.status !== "past_due" &&
    !subscription.pastDueAt,
  );

  if (subscriptionActive && subscription) {
    const peopleCapacity = subscription.peoplePerEvent ?? 100000;
    if (people > peopleCapacity) {
      throw new EventPlanLimitError(
        "O plano atual não comporta a quantidade de pessoas deste evento.",
        "GUEST_LIMIT_EXCEEDED",
        409,
        { currentPeopleCapacity: people, requiredPeopleCapacity: people, currentPlanCapacity: peopleCapacity },
      );
    }
    const publishedMonthly = await EventDB.countDocuments({
      organizationId,
      archivedAt: null,
      published: true,
      ticketingMode: { $ne: true },
    "billingGrant.kind": "monthly",
      _id: { $ne: eventId },
    }).session(session);
    if (subscription.maxActiveEvents === null || publishedMonthly < (subscription.maxActiveEvents ?? 0)) {
      const activatedAt = now;
      const grant: PublicationGrant = {
        kind: "monthly",
        chargeId: subscription._id,
        peoplePerEvent: peopleCapacity,
        mode,
        status: "active",
        validUntil: subscription.expiresAt,
        subscriptionId: subscription._id,
        activatedAt,
      };
      if (!previous) {
        await new EventPublicationDB({
          organizationId,
          eventId,
          kind: "monthly",
          chargeId: subscription._id,
          peoplePerEvent: peopleCapacity,
          mode,
          subscriptionId: subscription._id,
          status: "active",
          activatedAt,
          validUntil: subscription.expiresAt,
        }).save({ session });
      } else {
        await EventPublicationDB.updateOne(
          { _id: previous._id },
          { $set: { kind: "monthly", chargeId: subscription._id, peoplePerEvent: peopleCapacity, mode,
            subscriptionId: subscription._id, priorCreditAllocations, creditAllocations: [], creditChargeId: null,
            status: "active", activatedAt, validUntil: subscription.expiresAt } },
          { session },
        );
      }
      await BillingLedgerDB.create([{
        organizationId,
        kind: "publication_activated",
        mode,
        eventId,
        subscriptionId: subscription._id,
        state: "active",
        metadata: { benefitKind: "monthly", peoplePerEvent: peopleCapacity },
        actorRole: "organizer",
      }], { session });
      await EventDB.updateOne(
        { _id: eventId, organizationId, archivedAt: null },
        { $set: { published: true, billingGrant: grant } },
        { session },
      );
      event.published = true;
      return grant;
    }
  }

  if (preferredKind === "package" && !subscriptionActive) {
    const publicationCreditCost = await getPublicationCreditCost(session);
    // The configured server cost remains authoritative; never silently debit a different amount than the organizer confirmed.
    if (expectedPublicationCreditCost !== undefined && expectedPublicationCreditCost !== publicationCreditCost) {
      throw new EventPlanLimitError(`A regra mudou para ${publicationCreditCost} crédito(s) por publicação. Revise o saldo e confirme novamente.`, "PUBLICATION_COST_CHANGED", 409, { publicationCreditCost });
    }
    const packs = await CheckoutChargeDB.find({
      organizationId,
      mode,
      status: "approved",
      packageCreditGrant: { $gt: 0 },
      peoplePerEvent: { $gte: people },
    }).sort({ validUntil: 1, _id: 1 }).session(session).lean();
    const allocations: {
      pack: (typeof packs)[number];
      credits: number;
    }[] = [];
    let creditsNeeded = publicationCreditCost;
    for (const pack of packs) {
      const used = await consumedPublicationCredits(organizationId, pack._id, session);
      const credits = Math.min(
        creditsNeeded,
        Math.max(0, pack.packageCreditGrant - used),
      );
      if (credits <= 0) continue;
      allocations.push({ pack, credits });
      creditsNeeded -= credits;
      if (creditsNeeded === 0) break;
    }
    if (creditsNeeded > 0) {
      throw new EventPlanLimitError(
        `São necessários ${publicationCreditCost} crédito(s) compatíveis para publicar.`,
        "NO_PUBLICATION_CREDITS",
        409,
        { publicationCreditCost, availableCredits: publicationCreditCost - creditsNeeded },
      );
    }

    const primary = allocations[0]?.pack;
    if (!primary) {
      throw new EventPlanLimitError(
        "Não há créditos avulsos compatíveis disponíveis.",
        "NO_PUBLICATION_CREDITS",
        409,
      );
    }
    const activatedAt = now;
    const validUntil = creditPublicationExpiry(activatedAt);
    const grant: PublicationGrant = {
      kind: "package",
      chargeId: primary._id,
      peoplePerEvent: primary.peoplePerEvent,
      mode,
      status: "active",
      validUntil,
      creditChargeId: primary._id,
      activatedAt,
    };
    const creditAllocations = allocations.map(({ pack, credits }) => ({
      creditChargeId: pack._id,
      credits,
    }));
    if (!previous) {
      await new EventPublicationDB({
        organizationId,
        eventId,
        kind: "package",
        chargeId: primary._id,
        creditChargeId: primary._id,
        peoplePerEvent: primary.peoplePerEvent,
        creditsConsumed: publicationCreditCost,
        creditAllocations,
        mode,
        status: "active",
        activatedAt,
        validUntil,
      }).save({ session });
    } else {
      await EventPublicationDB.updateOne(
        { _id: previous._id },
        {
          $set: {
            kind: "package",
            chargeId: primary._id,
            creditChargeId: primary._id,
            peoplePerEvent: primary.peoplePerEvent,
            creditsConsumed: publicationCreditCost,
            creditAllocations,
            priorCreditAllocations,
            mode,
            status: "active",
            suspendedAt: null,
            suspendedReason: null,
            activatedAt,
            validUntil,
          },
        },
        { session },
      );
    }
    for (const { pack, credits } of allocations) {
      await CheckoutChargeDB.updateOne(
        { _id: pack._id },
        { $inc: { packageCreditConsumed: credits } },
        { session },
      );
    }
    await BillingLedgerDB.create([{
      organizationId,
      kind: "credit_consumed",
      mode,
      eventId,
      chargeId: primary._id,
      state: "consumed",
      metadata: {
        creditsConsumed: publicationCreditCost,
        allocations: creditAllocations.map(({ creditChargeId, credits }) => ({
          chargeId: String(creditChargeId),
          credits,
        })),
      },
      actorRole: "organizer",
    }], { session });
    await BillingLedgerDB.create([{
      organizationId,
      kind: "publication_activated",
      mode,
      eventId,
      chargeId: primary._id,
      state: "active",
      metadata: {
        benefitKind: "package",
        peoplePerEvent: primary.peoplePerEvent,
        creditsConsumed: publicationCreditCost,
        activatedAt,
        validUntil,
      },
      actorRole: "organizer",
    }], { session });
    await EventDB.updateOne(
      { _id: eventId, organizationId, archivedAt: null },
      { $set: { published: true, billingGrant: grant } },
      { session },
    );
    event.published = true;
    return grant;
  }

  if (subscriptionActive) {
    throw new EventPlanLimitError("Sua assinatura atingiu o limite de eventos ativos.", "PLAN_LIMIT_REACHED", 409);
  }
  throw new EventPlanLimitError("Escolha um plano ou compre uma publicação avulsa.", "PLAN_REQUIRED", 402);
}

export async function publicationGrant(
  organizationId: Types.ObjectId,
  eventId: Types.ObjectId,
  session: ClientSession,
  preferredKind?: "monthly" | "package",
  expectedPublicationCreditCost?: number,
) {
  return activateEventPublication(organizationId, eventId, session, preferredKind, expectedPublicationCreditCost);
}

export async function isEventPublicationActive(
  event: {
    organizationId?: Types.ObjectId | null;
    billingGrant?: { kind: "package" | "monthly"; chargeId: Types.ObjectId; peoplePerEvent: number; mode?: "test"|"production"; status?: "active"|"suspended"|"expired"|"revoked"; validUntil?: Date|null; subscriptionId?: Types.ObjectId };
  },
) {
  if (!event.billingGrant || !event.organizationId) return true;
  const now = new Date();
  const mode = await mercadoPagoActiveMode();
  if (event.billingGrant.status && event.billingGrant.status !== "active") return false;
  // Credit balance never expires, but each new package publication has its own validity.
  if (event.billingGrant.kind === "package" && !creditPublicationWithinValidity(event.billingGrant.validUntil, now.getTime())) return false;
  if (event.billingGrant.mode && event.billingGrant.mode !== mode) return false;
  if (event.billingGrant.kind === "monthly") {
    const subscription = await SubscriptionDB.findOne({ organizationId: event.organizationId }).lean();
    return Boolean(
      subscription &&
      !subscription.revokedAt &&
      subscription.expiresAt &&
      subscription.expiresAt.getTime() > now.getTime() &&
      subscription.status !== "past_due",
    );
  }
  const charge = await CheckoutChargeDB.findOne({
    _id: event.billingGrant.chargeId,
    organizationId: event.organizationId,
    mode,
    status: "approved",
  }).lean();
  return Boolean(charge);
}
