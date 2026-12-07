import { EventPlanLimitError, publicationGrant, requireEventCapacity } from "@/lib/billing";
import type { Types } from "mongoose";
import { eventSlug } from "@/lib/event-slug";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import type { EventSchema } from "@/lib/event-schema";
import type { InvitationDesign } from "@/lib/invitation-design";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";
import RSVPDB from "@/models/RSVPDB";
import type { z } from "zod";
import { validateEventSchedule, type EventSchedule } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";

type OrganizerScope = { userId: Types.ObjectId; organizationId: Types.ObjectId };

export const ORGANIZER_EVENT_FIELDS =
  "organizationId billingGrant guests slug image localCoverPending eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList published rsvpDeadline archivedAt invitationVersion ticketingMode ticketDescription ticketCategory ticketAgeRating ticketEndsAt";

export class MissingCompanionNoticeError extends Error {}
export class InvalidEventScheduleError extends Error {
  field: EventScheduleIssueField;

  constructor(field: EventScheduleIssueField, message: string) {
    super(message);
    this.field = field;
  }
}

export class StudioEventConflictError extends Error {}
export class StudioGiftConflictError extends Error {}

type EventScheduleIssueField =
  "dateOfEvent" | "timeOfEvent" | "rsvpDeadline";

function validateCompanionNotice(event: {
  allowCompanions?: boolean;
  companionPolicy?: string;
  companionNotice?: string;
}) {
  if (event.allowCompanions && event.companionPolicy === "custom" && !event.companionNotice?.trim()) {
    throw new MissingCompanionNoticeError("Informe o aviso personalizado para acompanhantes.");
  }
}

function validateSchedule(
  event: EventSchedule,
  previous?: EventSchedule,
) {
  const issue = validateEventSchedule(event, { previous });
  if (issue) throw new InvalidEventScheduleError(issue.field, issue.message);
}

export async function listOrganizerEvents(
  scope: OrganizerScope,
  { before, archived }: { before?: string; archived: boolean },
) {
  const pageSize = 25;
  const events = await EventDB.find({
    organizationId: scope.organizationId,
    archivedAt: archived ? { $ne: null } : null,
    ...(before ? { _id: { $lt: before } } : {}),
  }).select(ORGANIZER_EVENT_FIELDS).sort({ _id: -1 }).limit(pageSize + 1).lean();

  const page = events.slice(0, pageSize);
  const eventIds = page.map((event) => event._id);
  const attendance = eventIds.length ? await RSVPDB.aggregate<{
    _id: unknown;
    total: number;
    pending: number;
    confirmedPeople: number;
  }>([
    { $match: { eventId: { $in: eventIds } } },
    { $group: {
      _id: "$eventId",
      total: { $sum: 1 },
      pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
      confirmedPeople: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, { $add: [1, "$companionCount"] }, 0] } },
    } },
  ]) : [];
  const stats = new Map(attendance.map((row) => [String(row._id), row]));
  return {
    events: page.map((event) => {
      const row = stats.get(String(event._id));
      const legacy = event.guests?.length ?? 0;
      return {
        ...event,
        stats: {
          total: (row?.total ?? 0) + legacy,
          pending: row?.pending ?? 0,
          confirmedPeople: (row?.confirmedPeople ?? 0) + legacy,
          confirmed: row?.confirmedPeople ?? 0,
          maybe: 0,
          declined: 0,
        },
      };
    }),
    nextCursor: events.length > pageSize ? String(page[page.length - 1]._id) : null,
  };
}

export async function getOrganizerEvent(scope: OrganizerScope, id: string) {
  return EventDB.findOne({ _id: id, organizationId: scope.organizationId })
    .select(`${ORGANIZER_EVENT_FIELDS} invitationDraft invitationPublished`)
    .lean();
}

export async function createOrganizerEvent(
  scope: OrganizerScope,
  fields: Omit<z.infer<typeof EventSchema>, "published"> & { localCoverPending?: boolean; ticketingMode?: true },
  design?: InvitationDesign,
  gifts: OrganizerStudioGift[] = [],
) {
  validateCompanionNotice(fields);
  validateSchedule(fields);
  if (fields.ticketingMode && fields.ticketEndsAt && new Date(fields.ticketEndsAt).getTime() <= (parseEventDateTime(fields.dateOfEvent, fields.timeOfEvent)?.getTime() ?? Infinity)) {
    throw new InvalidEventScheduleError("dateOfEvent", "O término deve ser posterior ao início.");
  }
  const result = await withDbTransaction(async (session) => {
    await requireEventCapacity(scope.organizationId, session);
    const event = new EventDB({
      ...fields,
      organizationId: scope.organizationId,
      published: false,
      emailNotificationsEnabled: false,
      ...(design ? { invitationDraft: design } : {}),
    });
    event.slug = eventSlug(event.eventName, String(event._id));
    await event.save({ session });
    if (gifts.length) {
      await GiftItemDB.insertMany(
        gifts.map((gift, order) => ({ eventId: event._id, ...gift, order })),
        { session },
      );
    }
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: "event.create",
    }, session);
    const saved = await EventDB.findOne({ _id: event._id, organizationId: scope.organizationId }).select(ORGANIZER_EVENT_FIELDS).session(session).lean();
    return saved;
  });
  if (result) {
    try {
      if ((await EventDB.countDocuments({organizationId:scope.organizationId})) !== 1) return result;
      const { notifyOrganizationOwner } = await import("@/lib/notifications/triggers");
      await notifyOrganizationOwner("first_invitation_created", scope.organizationId, {eventId: result._id, dedupeKey:`first_invitation:${scope.organizationId}`,payload:{eventId:String(result._id),eventName:result.eventName}});
      const { flushOutboxSoon } = await import("@/lib/notifications/flush"); flushOutboxSoon(3);
    } catch (error) { console.error("Falha ao agendar aviso de convite",error); }
  }
  return result;
}

export type OrganizerStudioGift = {
  id?: string;
  name: string;
  description: string;
  quantity: number;
  url: string;
  image: string;
  kind?: "physical" | "pix";
  pixKey?: string;
  pixQr?: string;
  pixCopyPaste?: string;
  suggestedAmount?: number;
};

export async function updateOrganizerStudioEvent(
  scope: OrganizerScope,
  id: string,
  fields: Omit<z.infer<typeof EventSchema>, "published"> & { localCoverPending?: boolean },
  design: InvitationDesign,
  gifts: OrganizerStudioGift[],
  invitationVersion: number,
  publishDesign: boolean,
) {
  return withDbTransaction(async (session) => {
    const filter = { _id: id, organizationId: scope.organizationId, archivedAt: null };
    const event = await EventDB.findOne(filter).session(session);
    if (!event) return null;
    if ((event.invitationVersion ?? 0) !== invitationVersion) {
      throw new StudioEventConflictError(
        "O convite foi alterado em outra sessão. Atualize a página antes de salvar.",
      );
    }

    const previousSchedule = {
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      rsvpDeadline: event.rsvpDeadline,
    };
    if (event.ticketingMode) {
      if (fields.allowOpenList === true || fields.allowCompanions === true || fields.allowRsvpChanges === true || (fields.rsvpDeadline !== undefined && fields.rsvpDeadline !== null)) throw new EventPlanLimitError("Eventos com ingressos não usam confirmação tradicional.", "EVENT_NOT_READY", 409);
      const { default: Config } = await import("@/models/EventTicketConfigDB");
      const config = await Config.findOne({ eventId: event._id }).session(session);
      if (config?.enabled && (fields.dateOfEvent !== undefined && fields.dateOfEvent !== event.dateOfEvent || fields.timeOfEvent !== undefined && fields.timeOfEvent !== event.timeOfEvent || fields.addressOfEvent !== undefined && fields.addressOfEvent !== event.addressOfEvent || fields.city !== undefined && fields.city !== event.city || fields.state !== undefined && fields.state !== event.state)) throw new EventPlanLimitError("Data e local de evento com inscrições abertas exigem tratamento específico.", "EVENT_NOT_READY", 409);
      if (config && !config.enabled) await Config.updateOne({ eventId: event._id }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    }
    event.set(fields);
    validateCompanionNotice(event);
    validateSchedule({
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      rsvpDeadline: event.rsvpDeadline,
    }, previousSchedule);

    const currentGifts = await GiftItemDB.find({ eventId: event._id }).session(session);
    const requestedIds = gifts.flatMap((gift) => gift.id ? [gift.id] : []);
    if (new Set(requestedIds).size !== requestedIds.length) {
      throw new StudioGiftConflictError("Há presentes duplicados na lista.");
    }
    const currentById = new Map(currentGifts.map((gift) => [String(gift._id), gift]));
    const nextGifts: {
      gift: OrganizerStudioGift;
      current?: (typeof currentGifts)[number];
    }[] = gifts.map((gift) => {
      const current = gift.id ? currentById.get(gift.id) : undefined;
      if (gift.id && !current) {
        throw new StudioGiftConflictError("A lista de presentes mudou. Atualize a página antes de continuar.");
      }
      if (current && (current.kind ?? "physical") !== (gift.kind ?? "physical")) throw new StudioGiftConflictError("O tipo do presente não pode ser alterado.");
      const occupied = current
        ? current.received + current.reservations.length
        : 0;
      if (gift.quantity < occupied) {
        throw new StudioGiftConflictError(
          `${current?.name ?? gift.name} já possui ${occupied} unidade(s) reservada(s) ou recebida(s).`,
        );
      }
      return { gift, current };
    });

    const retainedIds = new Set(requestedIds);
    const removed = currentGifts.filter((gift) => !retainedIds.has(String(gift._id)));
    const protectedGift = removed.find(
      (gift) => gift.received > 0 || gift.reservations.length > 0,
    );
    if (protectedGift) {
      throw new StudioGiftConflictError(
        `${protectedGift.name} não pode ser removido porque já possui reserva ou recebimento.`,
      );
    }

    const nextVersion = invitationVersion + 1;
    // Convite no ar: campos gerais são lidos ao vivo, então o design publicado é atualizado junto, de forma atômica.
    const applyToPublished = publishDesign || event.published !== false;
    if (applyToPublished && fields.localCoverPending) throw new StudioEventConflictError("Envie a imagem antes de atualizar um convite publicado.");
    const updated = await EventDB.updateOne(
      {
        ...filter,
        ...(invitationVersion === 0
          ? { $or: [{ invitationVersion: 0 }, { invitationVersion: null }] }
          : { invitationVersion }),
      },
      {
        $set: {
          ...fields,
          invitationVersion: nextVersion,
          invitationDraft: design,
          ...(applyToPublished ? { invitationPublished: design } : {}),
        },
      },
      { session, runValidators: true },
    );
    if (!updated.modifiedCount) {
      throw new StudioEventConflictError(
        "O convite foi alterado em outra sessão. Atualize a página antes de salvar.",
      );
    }

    if (removed.length) {
      await GiftItemDB.deleteMany({
        eventId: event._id,
        _id: { $in: removed.map((gift) => gift._id) },
      }, { session });
    }
    for (const [order, { gift, current }] of nextGifts.entries()) {
      const values = {
        name: gift.name,
        description: gift.description,
        quantity: gift.quantity,
        url: gift.url,
        image: gift.image,
        kind: gift.kind ?? "physical", pixKey: gift.pixKey ?? "", pixQr: gift.pixQr ?? "", pixCopyPaste: gift.pixCopyPaste ?? "", suggestedAmount: gift.suggestedAmount ?? 0,
        order,
      };
      if (current) {
        await GiftItemDB.updateOne(
          { _id: current._id, eventId: event._id },
          { $set: values },
          { session, runValidators: true },
        );
      } else {
        await GiftItemDB.create([{ eventId: event._id, ...values }], { session });
      }
    }

    await new InvitationRevisionDB({
      eventId: event._id,
      number: nextVersion,
      design,
      action: applyToPublished ? "publish" : "draft",
      authorId: scope.userId,
    }).save({ session });
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: applyToPublished ? "event.studio_publish" : "event.studio_save",
    }, session);

    return {
      version: nextVersion,
      event: await EventDB.findOne(filter)
        .select(`${ORGANIZER_EVENT_FIELDS} invitationDraft`)
        .session(session)
        .lean(),
    };
  });
}

export async function updateOrganizerEvent(
  scope: OrganizerScope,
  id: string,
  fields: Partial<z.infer<typeof EventSchema>>,
  preferredKind?: "monthly" | "package",
) {
  const result = await withDbTransaction(async (session) => {
    const filter = { _id: id, organizationId: scope.organizationId, archivedAt: null };
    const event = await EventDB.findOne(filter).session(session);
    if (!event) return null;

    if (event.ticketingMode) {
      if (fields.allowOpenList === true || fields.allowCompanions === true || fields.allowRsvpChanges === true || (fields.rsvpDeadline !== undefined && fields.rsvpDeadline !== null)) throw new EventPlanLimitError("Eventos com ingressos não usam confirmação tradicional.", "EVENT_NOT_READY", 409);
      const { default: Config } = await import("@/models/EventTicketConfigDB");
      const config = await Config.findOne({ eventId: event._id }).session(session);
      const detailsChanged = (["eventName","dateOfEvent","timeOfEvent","addressOfEvent","city","state","locationUrl","ticketDescription","ticketCategory","ticketAgeRating","ticketEndsAt"] as const).some(key => fields[key] !== undefined && fields[key] !== event[key]);
      if (config?.enabled && detailsChanged) throw new EventPlanLimitError("Alterações de evento com inscrições abertas exigem tratamento específico.", "EVENT_NOT_READY", 409);
      if (config && !config.enabled && detailsChanged) await Config.updateOne({ eventId: event._id }, { $set: { reviewedAt: null, reviewedBy: null, reviewVersion: 0 } }, { session });
    }
    const previousPublished = event.published === true;
    const previousSchedule = {
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      rsvpDeadline: event.rsvpDeadline,
    };
    event.set(fields);
    validateCompanionNotice(event);
    validateSchedule({
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      rsvpDeadline: event.rsvpDeadline,
    }, previousSchedule);
    if (event.ticketingMode && event.ticketEndsAt && new Date(event.ticketEndsAt).getTime() <= (parseEventDateTime(event.dateOfEvent,event.timeOfEvent)?.getTime() ?? Infinity)) {
      throw new InvalidEventScheduleError("dateOfEvent", "O término deve ser posterior ao início.");
    }
    const replacePendingCover = fields.published === true && event.localCoverPending === true;
    if (replacePendingCover) {
      if (!fields.image?.startsWith("https://res.cloudinary.com/")) throw new EventPlanLimitError("Finalize a imagem local no estúdio antes de publicar.", "EVENT_NOT_READY", 409);
      // Same transaction as the publication grant: no credit is consumed if the image cannot be committed.
      await EventDB.updateOne(filter, { $set: { image: fields.image, localCoverPending: false } }, { session });
    }
    const grant = fields.published === true ? await publicationGrant(scope.organizationId, event._id, session, preferredKind) : undefined;
    const initialDesign = fields.published === true && event.invitationDraft
      ? { invitationPublished: event.invitationDraft }
      : {};
    const updated = await EventDB.findOneAndUpdate(filter, { $set: { ...fields, ...initialDesign, ...(replacePendingCover ? { localCoverPending: false } : {}), ...(grant ? { billingGrant: grant } : {}) } }, { session, new: true, runValidators: true })
      .select(ORGANIZER_EVENT_FIELDS).lean();
    if (!updated) return null;
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: "event.update",
    }, session);
    return {updated,previousPublished,changed: fields.published !== undefined && previousPublished !== (updated.published === true)};
  });
  if (result?.changed) {
    try {
      const {notifyOrganizationOwner}=await import("@/lib/notifications/triggers");
      const type=result.updated.published ? "invitation_published":"invitation_unpublished";
      await notifyOrganizationOwner(type,scope.organizationId,{eventId:result.updated._id,dedupeKey:`${type}:${result.updated._id}:${result.updated.updatedAt?.getTime() ?? Date.now()}`,payload:{eventId:String(result.updated._id),eventName:result.updated.eventName}});
      const {flushOutboxSoon}=await import("@/lib/notifications/flush");flushOutboxSoon(3);
    } catch(error){console.error("Falha ao agendar aviso de publicação",error);}
  }
  return result?.updated ?? null;
}

export async function archiveOrganizerEvent(scope: OrganizerScope, id: string, archived = true) {
  const now = new Date();
  return withDbTransaction(async (session) => {
    const match = { _id: id, organizationId: scope.organizationId };
    const currentState = archived ? null : { $ne: null };
    if (archived && await EventDB.exists({...match,ticketingMode:true}).session(session)) {
      const {default:Config}=await import("@/models/EventTicketConfigDB");
      const {default:Orders}=await import("@/models/EventTicketOrderDB");
      const config=await Config.findOne({eventId:id}).session(session);
      if (config?.enabled || await Orders.exists({eventId:id,organizationId:scope.organizationId,status:{$nin:["refunded","expired"]}}).session(session)) throw new EventPlanLimitError("Cancele o evento e resolva os pedidos antes de arquivar.","EVENT_NOT_READY",409);
    }
    if (!archived) {
      const archivedEvent = await EventDB.exists({ ...match, archivedAt: currentState }).session(session);
      if (archivedEvent) await requireEventCapacity(scope.organizationId, session);
    }
    const event = await EventDB.findOneAndUpdate(
      { ...match, archivedAt: currentState },
      { $set: { archivedAt: archived ? now : null, published: false } },
      { session, new: true },
    ).select(ORGANIZER_EVENT_FIELDS).lean();
    if (!event) {
      return EventDB.findOne({ ...match, archivedAt: archived ? { $ne: null } : null })
        .select(ORGANIZER_EVENT_FIELDS).session(session).lean();
    }
    await recordAudit({
      actorId: scope.userId,
      role: "organizer",
      organizationId: scope.organizationId,
      resourceId: event._id,
      action: archived ? "event.archive" : "event.restore",
    }, session);
    return event;
  });
}
