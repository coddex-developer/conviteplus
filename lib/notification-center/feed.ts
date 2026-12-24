import { Types, type PipelineStage } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { formatBrl } from "@/lib/billing-display";
import { supportPath } from "@/lib/support-display";
import { formatEventDate } from "@/lib/date-format";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import { RouteError } from "@/shared/http/route";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import RSVPDB from "@/models/RSVPDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import NotificationStateDB from "@/models/NotificationStateDB";
import type { NotificationPrincipal } from "./auth";
import type { NotificationFeed, NotificationFeedQuery, NotificationItem, NotificationMutationAction } from "./types";

export const notificationIdPattern = /^(request|change|rsvp|billing|support):[a-f0-9]{24}:\d{1,16}$/;
type Source = "request" | "change" | "rsvp" | "billing" | "support";
type Stage = PipelineStage;
type RawNotice = {
  id: string; source: Source; sourceId: string; category: NotificationItem["category"];
  createdAt: Date; readAt: Date | null; archivedAt: Date | null; important: boolean;
  summary?: { text: string; symbol?: NotificationItem["symbol"] };
  canMarkUnread: boolean; title?: string; actorName?: string; eventId?: string;
  eventName?: string; dateOfEvent?: string; eventPublished?: boolean; eventArchived?: Date | null;
  status?: string; subject?: string; amountCents?: number; planName?: string;
  changes?: { field: string; from: string | number; to: string | number }[];
};
const literal = (value: unknown) => ({ $literal: value });
const fallback = (value: unknown, empty: unknown = "") => ({ $ifNull: [value, empty] });
const labels: Record<string, string> = {
  name: "Nome", phone: "Telefone", status: "Resposta", companionCount: "Acompanhantes", childCompanionCount: "Crianças",
  accountLinked: "Vinculação da conta", giftReserved: "Presente reservado", giftReleased: "Reserva liberada", confirmed: "Vai participar", maybe: "Talvez",
  declined: "Não vai participar", pending: "Aguardando resposta", approved: "Aprovado", rejected: "Recusado",
};
// Search and display share the same text before pagination. Keep older titles
// as search aliases for users who remember the previous wording.
const summary = (alias: string, text: unknown, symbol?: NotificationItem["symbol"]) =>
  ({ alias, text, ...(symbol ? { symbol } : {}) });
const withName = (...parts: unknown[]) => ({ $concat: [fallback("$guestName", "Um convidado"), ...parts] });
const responseSummary = {
  $switch: { branches: [
    { case: { $eq: ["$status", "confirmed"] }, then: summary("Presença confirmada", {
      $cond: [{ $gt: [fallback("$companionCount", 0), 0] },
        { $concat: ["Você confirmou presença com ", { $toString: "$companionCount" }, { $cond: [{ $eq: ["$companionCount", 1] }, " acompanhante.", " acompanhantes."] }] },
        "Você confirmou presença."],
    }, "confirmed") },
    { case: { $eq: ["$status", "maybe"] }, then: summary("Resposta registrada: talvez", "Você respondeu que talvez participe.", "maybe") },
    { case: { $eq: ["$status", "declined"] }, then: summary("Resposta registrada: não vou", "Você informou que não vai ao evento.", "declined") },
  ], default: summary("Resposta registrada", "Sua resposta foi registrada.") },
};
const changeValue = (field: string) => ({
  $let: {
    vars: { entry: { $arrayElemAt: [{ $filter: { input: fallback("$changes", []), as: "change", cond: { $eq: ["$$change.field", field] } } }, 0] } },
    in: "$$entry.to",
  },
});
const hasChange = (field: string) => ({ $in: [field, fallback("$changes.field", [])] });
const giftName = (field: "giftReserved" | "giftReleased") => ({
  $convert: { input: changeValue(field), to: "string", onNull: "Presente", onError: "Presente" },
});
const activitySummary = {
  $let: {
    vars: { status: changeValue("status") },
    in: { $switch: { branches: [
      { case: hasChange("giftReserved"), then: summary("Lista de presentes atualizada", withName(" reservou o presente “", giftName("giftReserved"), "”."), "gift") },
      { case: hasChange("giftReleased"), then: summary("Lista de presentes atualizada", withName(" cancelou a reserva de “", giftName("giftReleased"), "”."), "gift") },
      { case: { $eq: ["$$status", "confirmed"] }, then: summary("Presença confirmada", withName(" confirmou presença."), "confirmed") },
      { case: { $eq: ["$$status", "declined"] }, then: summary("Participação atualizada", withName(" informou que não vai ao evento."), "declined") },
      { case: { $eq: ["$$status", "maybe"] }, then: summary("Atualização de convidado", withName(" respondeu que talvez participe."), "maybe") },
      { case: hasChange("accountLinked"), then: summary("Convidado vinculado", withName(" vinculou a conta ao convite.")) },
      { case: hasChange("companionCount"), then: summary("Atualização de convidado", withName(" alterou o número de acompanhantes.")) },
      { case: hasChange("childCompanionCount"), then: summary("Atualização de convidado", withName(" alterou o número de crianças.")) },
    ], default: summary("Atualização de convidado", withName(" atualizou os dados do convite.")) } },
  },
};
const requestSummary = (guest: boolean) => ({
  $switch: { branches: [
    { case: { $eq: ["$status", "approved"] }, then: guest
      ? summary("Seu pedido foi aprovado", "Seu pedido de participação foi aprovado.")
      : summary("Pedido aprovado", { $concat: ["O pedido de ", fallback("$guestName", "participação"), " foi aprovado."] }) },
    { case: { $eq: ["$status", "rejected"] }, then: guest
      ? summary("Seu pedido não foi aprovado", "Seu pedido de participação foi recusado.")
      : summary("Pedido recusado", { $concat: ["O pedido de ", fallback("$guestName", "participação"), " foi recusado."] }) },
  ], default: guest
    ? summary("Pedido aguardando resposta", "Seu pedido aguarda a resposta do organizador.")
    : summary("Nova solicitação de participação", withName(" pediu para participar do evento.")) },
});

function eventLookup(): Stage[] {
  return [
    { $lookup: { from: EventDB.collection.name, localField: "eventId", foreignField: "_id",
      pipeline: [{ $project: { eventName: 1, dateOfEvent: 1, published: 1, archivedAt: 1 } }], as: "event" } },
    { $unwind: "$event" },
  ];
}
const eventProjection = {
  eventId: { $toString: "$eventId" }, eventName: "$event.eventName", dateOfEvent: "$event.dateOfEvent",
  eventPublished: { $ne: ["$event.published", false] }, eventArchived: fallback("$event.archivedAt", null),
};

/** Every union begins with a source ownership predicate, before the common state lookup. */
async function sourcePipeline(principal: NotificationPrincipal, ids?: readonly string[]): Promise<Stage[]> {
  const guest = principal.role === "guest";
  const admin = principal.role === "admin";
  if (!admin && !guest && !principal.organizationId) throw new RouteError("UNAUTHENTICATED");
  const eventIds = guest ? [] : await EventDB.distinct("_id", admin
    ? { organizationId: null }
    : { organizationId: new Types.ObjectId(principal.organizationId), archivedAt: null });
  const eventScope = { eventId: { $in: eventIds } };
  const accountScope = guest ? { accountId: new Types.ObjectId(principal.subjectId) } : {};
  const onlySourceIds = (source: Source) => ids ? { _id: { $in: ids.filter(id => id.startsWith(source + ":")).map(id => new Types.ObjectId(id.split(":")[1])) } } : {};
  const request: Stage[] = [
    { $match: { ...(guest ? accountScope : eventScope), ...onlySourceIds("request") } },
    ...eventLookup(),
    { $project: {
      _id: 0, source: literal("request"), sourceId: { $toString: "$_id" }, category: literal("requests"),
      ...eventProjection, actorName: fallback("$guestName", "Convidado"), status: 1,
      summary: requestSummary(guest), createdAt: guest ? fallback("$updatedAt", "$createdAt") : fallback("$requestedAt", "$createdAt"),
      readAt: guest ? fallback("$guestReadAt", null) : admin ? fallback("$adminReadAt", null) : literal(null),
      archivedAt: guest ? fallback("$guestDismissedAt", null) : admin ? fallback("$adminDismissedAt", null) : literal(null),
      important: guest ? { $in: ["$status", ["approved", "rejected"]] } : { $eq: ["$status", "pending"] },
      canMarkUnread: guest ? { $ne: ["$status", "pending"] } : literal(true),
    } },
  ];
  const union = (collection: string, pipeline: Stage[]): PipelineStage => ({ $unionWith: { coll: collection, pipeline: pipeline as Exclude<PipelineStage, PipelineStage.Out | PipelineStage.Merge>[] } });
  const pipeline = [...request];
  if (!guest) pipeline.push(union(RSVPChangeNotificationDB.collection.name, [
    { $match: { ...eventScope, ...onlySourceIds("change") } }, ...eventLookup(),
    { $project: {
      _id: 0, source: literal("change"), sourceId: { $toString: "$_id" }, category: literal("activity"),
      ...eventProjection, actorName: "$guestName", changes: 1, createdAt: 1,
      summary: activitySummary,
      linkedAlias: { $cond: [hasChange("accountLinked"), "Convidado vinculado", null] },
      readAt: admin ? fallback("$readAt", null) : fallback("$organizerReadAt", null),
      archivedAt: admin ? fallback("$dismissedAt", null) : literal(null), important: literal(false), canMarkUnread: literal(true),
    } },
  ]));
  if (guest) pipeline.push(union(RSVPDB.collection.name, [
    { $match: { ...accountScope, guestResponseAt: { $type: "date" }, ...onlySourceIds("rsvp") } }, ...eventLookup(),
    { $project: {
      _id: 0, source: literal("rsvp"), sourceId: { $toString: "$_id" }, category: literal("activity"),
      ...eventProjection, status: 1, createdAt: "$guestResponseAt", summary: responseSummary,
      readAt: fallback("$guestResponseReadAt", null), archivedAt: fallback("$guestResponseDismissedAt", null),
      important: literal(false), canMarkUnread: literal(true),
    } },
  ]));
  if (principal.role === "organizer") pipeline.push(union(BillingLedgerDB.collection.name, [
    { $match: { organizationId: new Types.ObjectId(principal.organizationId), kind: "subscription_renewed", mode: await mercadoPagoActiveMode(), state: "active", ...onlySourceIds("billing") } },
    { $project: {
      _id: 0, source: literal("billing"), sourceId: { $toString: "$_id" }, category: literal("billing"),
      title: literal("Pagamento da assinatura confirmado"), createdAt: 1, amountCents: 1,
      planName: { $cond: [{ $eq: [{ $type: "$metadata.planName" }, "string"] }, "$metadata.planName", "Assinatura"] },
      readAt: fallback("$organizerReadAt", null), archivedAt: literal(null), important: literal(false), canMarkUnread: literal(true),
    } },
  ]));
  const supportScope = admin ? {} : {
    requesterRole: principal.role, requesterId: new Types.ObjectId(principal.subjectId),
    organizationId: principal.organizationId ? new Types.ObjectId(principal.organizationId) : null,
  };
  const supportDate = admin ? fallback("$lastRequesterMessageAt", "$createdAt") : "$lastAdminMessageAt";
  const supportUnread = admin ? "$adminUnread" : "$requesterUnread";
  pipeline.push(union(SupportTicketDB.collection.name, [
    { $match: { ...supportScope, ...(!admin ? { lastAdminMessageAt: { $type: "date" } } : {}), ...onlySourceIds("support") } },
    { $project: {
      _id: 0, source: literal("support"), sourceId: { $toString: "$_id" }, category: literal("support"),
      title: literal(admin ? "Nova mensagem de suporte" : "O suporte respondeu ao seu chamado"),
      subject: 1, actorName: fallback("$requesterName", "Usuário"), status: 1, createdAt: supportDate,
      readAt: { $cond: [{ $eq: [supportUnread, true] }, null, supportDate] }, archivedAt: literal(null),
      important: { $eq: ["$status", "open"] }, canMarkUnread: literal(true),
    } },
  ]));
  pipeline.push(
    { $match: { createdAt: { $type: "date" } } },
    { $set: { id: { $concat: ["$source", ":", "$sourceId", ":", { $toString: { $toLong: "$createdAt" } }] } } },
  );
  if (ids) pipeline.push({ $match: { id: { $in: [...ids] } } });
  pipeline.push(
    { $lookup: {
      from: NotificationStateDB.collection.name,
      let: { stateId: { $concat: [literal(principal.recipientKey + "|"), "$id"] } },
      pipeline: [{ $match: { $expr: { $eq: ["$_id", "$$stateId"] } } }, { $limit: 1 }], as: "savedState",
    } },
    { $set: { savedState: { $arrayElemAt: ["$savedState", 0] } } },
    { $set: {
      readAt: { $cond: [{ $eq: ["$savedState.readOverride", true] }, "$savedState.readAt", "$readAt"] },
      archivedAt: { $cond: [{ $eq: ["$savedState.archiveOverride", true] }, "$savedState.archivedAt", "$archivedAt"] },
    } },
    { $unset: "savedState" },
  );
  return pipeline;
}

const readableValue = (field: string, value: unknown) => field === "status" ? labels[String(value)] ?? String(value) : String(value ?? "");
const asIso = (date: Date | null | undefined) => date ? new Date(date).toISOString() : null;

function toItem(row: RawNotice, principal: NotificationPrincipal): NotificationItem {
  const guest = principal.role === "guest", admin = principal.role === "admin";
  const title = row.eventName || row.title || "Atualização do evento";
  let tone: NotificationItem["tone"] = row.source === "request" ? "request" : row.source === "billing" ? "billing" : row.source === "support" ? "support" : "activity";
  let href: string | undefined, actionLabel = "Ver detalhes";
  let description = row.summary?.text || row.title || "";
  const details: NotificationItem["details"] = [];
  if (row.dateOfEvent && parseEventDateTime(row.dateOfEvent, "12:00")) details.push({ label: "Data do evento", value: formatEventDate(row.dateOfEvent) });
  if (row.source === "request") {
    if (row.status === "approved") tone = "success";
    if (row.status === "rejected") tone = "warning";
    details.push({ label: "Situação", value: labels[row.status ?? "pending"] ?? "Pendente" });
    if (guest) {
      href = row.status === "approved" ? `/convidado/convites/${row.eventId}` : row.eventPublished && !row.eventArchived ? `/e/${row.eventId}` : undefined;
      actionLabel = "Ver evento";
    } else {
      href = admin ? `/admin/notificacoes/historico/request/${row.sourceId}` : `/organizador/eventos/${row.eventId}/confirmacoes`;
      actionLabel = row.status === "pending" ? "Analisar solicitação" : "Ver solicitação";
    }
  } else if (row.source === "change") {
    const changes = row.changes ?? [];
    const gift = row.summary?.symbol === "gift";
    const linked = changes.some(change => change.field === "accountLinked");
    if (row.summary?.symbol === "confirmed" || (linked && !row.summary?.symbol)) tone = "success";
    if (row.summary?.symbol === "declined") tone = "warning";
    for (const change of changes) {
      const value = readableValue(change.field, change.to);
      const previous = readableValue(change.field, change.from);
      details.push({ label: labels[change.field] ?? change.field, value: previous && previous !== "—" ? `${previous} → ${value}` : value });
    }
    href = admin ? `/admin/notificacoes/historico/change/${row.sourceId}` : `/organizador/eventos/${row.eventId}/${gift ? "presentes" : linked ? "convidados" : "confirmacoes"}`;
    actionLabel = gift ? "Ver presentes" : "Ver convidado";
  } else if (row.source === "rsvp") {
    tone = row.status === "confirmed" ? "success" : row.status === "declined" ? "warning" : "activity";
    href = row.eventPublished && !row.eventArchived ? `/e/${row.eventId}` : undefined;
    actionLabel = "Ver evento";
  } else if (row.source === "billing") {
    description = `${row.planName || "Assinatura"} · ${formatBrl(row.amountCents ?? 0)}`;
    details.push({ label: "Valor", value: formatBrl(row.amountCents ?? 0) });
    href = "/organizador/assinatura"; actionLabel = "Ver assinatura";
  } else {
    description = row.subject ?? "Seu chamado recebeu uma atualização.";
    if (admin && row.actorName) details.push({ label: "Enviado por", value: row.actorName });
    href = supportPath(principal.role, row.sourceId); actionLabel = "Abrir conversa";
  }
  return {
    id: row.id, category: row.category, tone, symbol: row.summary?.symbol, title, description,
    createdAt: new Date(row.createdAt).toISOString(), readAt: asIso(row.readAt), archivedAt: asIso(row.archivedAt),
    important: row.important, canMarkUnread: row.canMarkUnread, eventId: row.eventId, eventName: row.eventName,
    href, actionLabel, details,
    ...(row.source === "request" && !guest && row.status === "pending" ? { decision: {
      endpoint: admin ? `/api/dashboard/notifications/${row.sourceId}` : `/api/organizador/eventos/${row.eventId}/confirmacoes`,
      requestId: row.sourceId, eventId: row.eventId!,
    } } : {}),
    ...(row.source === "change" && row.eventId ? { groupKey: `activity:${row.eventId}:${dateStringInTimeZone(DEFAULT_TIME_ZONE, new Date(row.createdAt))}` } : {}),
  };
}

export async function listNotificationFeed(principal: NotificationPrincipal, query: NotificationFeedQuery): Promise<NotificationFeed> {
  await dbConnect();
  const pipeline = await sourcePipeline(principal);
  if (query.since) pipeline.push({ $match: { createdAt: { $gte: query.since } } });
  const match: Record<string, unknown> = query.filter === "archived" ? { archivedAt: { $ne: null } } : { archivedAt: null };
  if (query.filter === "unread") Object.assign(match, { readAt: null, canMarkUnread: true });
  if (query.filter === "important") match.important = true;
  if (query.category !== "all") match.category = query.category;
  if (query.q) {
    const literalSearch = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    match.$or = ["title", "summary.text", "summary.alias", "linkedAlias", "actorName", "eventName", "subject", "planName"].map(field => ({ [field]: { $regex: literalSearch, $options: "i" } }));
  }
  // Count and page in Mongo: no hidden cap, no client filtering of one fetched page.
  pipeline.push({ $facet: {
    items: [{ $match: match }, { $sort: { createdAt: -1, id: -1 } }, { $skip: (query.page - 1) * query.pageSize }, { $limit: query.pageSize }],
    total: [{ $match: match }, { $count: "value" }],
    counts: [{ $group: {
      _id: null,
      total: { $sum: { $cond: [{ $eq: ["$archivedAt", null] }, 1, 0] } },
      archived: { $sum: { $cond: [{ $ne: ["$archivedAt", null] }, 1, 0] } },
      unread: { $sum: { $cond: [{ $and: [{ $eq: ["$archivedAt", null] }, { $eq: ["$readAt", null] }, "$canMarkUnread"] }, 1, 0] } },
      important: { $sum: { $cond: [{ $and: [{ $eq: ["$archivedAt", null] }, "$important"] }, 1, 0] } },
    } }],
  } });
  type Facet = { items: RawNotice[]; total: { value: number }[]; counts: (NotificationFeed["counts"] & { _id?: null })[] };
  const [result] = await ParticipationRequestDB.aggregate<Facet>(pipeline).option({ maxTimeMS: 12_000 });
  const total = result?.total[0]?.value ?? 0;
  const count = result?.counts[0];
  return {
    items: (result?.items ?? []).map(row => toItem(row, principal)),
    pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) },
    counts: { total: count?.total ?? 0, unread: count?.unread ?? 0, important: count?.important ?? 0, archived: count?.archived ?? 0 },
    serverTime: new Date().toISOString(),
  };
}

/** Re-resolve ownership and the exact source revision before persisting any state. */
export async function mutateNotifications(principal: NotificationPrincipal, ids: readonly string[], action: NotificationMutationAction) {
  await dbConnect();
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0 || uniqueIds.length > 100 || uniqueIds.some(id => !notificationIdPattern.test(id))) throw new RouteError("INVALID_BODY");
  const pipeline = await sourcePipeline(principal, uniqueIds);
  const notices = await ParticipationRequestDB.aggregate<RawNotice>(pipeline).option({ maxTimeMS: 12_000 });
  // Unknown, expired revisions and cross-tenant ids share the same response, with no partial write.
  if (notices.length !== uniqueIds.length) throw new RouteError("NOT_FOUND");
  const now = new Date();
  await NotificationStateDB.bulkWrite(notices.map(notice => ({ updateOne: {
    filter: { _id: `${principal.recipientKey}|${notice.id}` },
    update: {
      $set: {
        recipientKey: principal.recipientKey, notificationId: notice.id,
        ...((action === "read" || action === "unread") && notice.canMarkUnread ? { readOverride: true, readAt: action === "read" ? now : null } : {}),
        ...(action === "archive" || action === "restore" ? { archiveOverride: true, archivedAt: action === "archive" ? now : null } : {}),
      },
    }, upsert: true,
  } })), { ordered: false });
  // Read receipts in legacy views/counters remain consistent. Never change occurrence timestamps.
  if (action === "read") await syncLegacyRead(principal, notices.filter(notice => notice.canMarkUnread), now);
  return { updated: notices.length };
}

async function syncLegacyRead(principal: NotificationPrincipal, notices: RawNotice[], now: Date) {
  const updates = notices.map(async notice => {
    const id = new Types.ObjectId(notice.sourceId);
    const sameRevision = notice.createdAt;
    if (notice.source === "request") {
      if (principal.role === "organizer") return;
      const field = principal.role === "guest" ? "guestReadAt" : "adminReadAt";
      await ParticipationRequestDB.updateOne({ _id: id, ...(principal.role === "guest" ? { accountId: new Types.ObjectId(principal.subjectId), updatedAt: sameRevision } : { $or: [{ requestedAt: sameRevision }, { requestedAt: null, createdAt: sameRevision }] }) }, { $set: { [field]: now } }, { timestamps: false });
    } else if (notice.source === "change") {
      // The historical organizer receipt belongs to the organization, not to
      // this member. Keep it as a migration baseline, never a new shared write.
      if (principal.role === "organizer") return;
      await RSVPChangeNotificationDB.updateOne({ _id: id, createdAt: sameRevision }, { $set: { readAt: now } }, { timestamps: false });
    } else if (notice.source === "rsvp") {
      await RSVPDB.updateOne({ _id: id, accountId: new Types.ObjectId(principal.subjectId), guestResponseAt: sameRevision }, { $set: { guestResponseReadAt: now } }, { timestamps: false });
    } else if (notice.source === "billing") {
      // Billing is visible to several members; its read state is per account.
      return;
    } else {
      const admin = principal.role === "admin";
      const dateField = admin ? "lastRequesterMessageAt" : "lastAdminMessageAt";
      const scope = principal.role === "admin" ? {} : { requesterRole: principal.role, requesterId: new Types.ObjectId(principal.subjectId), organizationId: principal.organizationId ? new Types.ObjectId(principal.organizationId) : null };
      await SupportTicketDB.updateOne({ _id: id, ...scope, ...(admin ? { $or: [{ [dateField]: sameRevision }, { [dateField]: null, createdAt: sameRevision }] } : { [dateField]: sameRevision }) }, { $set: { [admin ? "adminUnread" : "requesterUnread"]: false } }, { timestamps: false });
    }
  });
  await Promise.all(updates);
}

/** Old clients still post source ids. Adapt them to current, owned occurrences. */
export async function markLegacyOrganizerNotificationsRead(principal: NotificationPrincipal, source: "change" | "billing", ids: readonly string[]) {
  if (principal.role !== "organizer" || !principal.organizationId) throw new RouteError("FORBIDDEN");
  if (ids.length === 0 || ids.length > 100 || ids.some(id => !/^[a-f0-9]{24}$/i.test(id))) throw new RouteError("INVALID_BODY");
  await dbConnect();
  const sourceIds = [...new Set(ids)].map(id => new Types.ObjectId(id));
  const organizationId = new Types.ObjectId(principal.organizationId);
  const notices = source === "billing"
    ? await BillingLedgerDB.find({ _id: { $in: sourceIds }, organizationId, kind: "subscription_renewed", mode: await mercadoPagoActiveMode(), state: "active", createdAt: { $type: "date" } }).select("_id createdAt").lean()
    : await RSVPChangeNotificationDB.find({ _id: { $in: sourceIds }, eventId: { $in: await EventDB.distinct("_id", { organizationId, archivedAt: null }) }, createdAt: { $type: "date" } }).select("_id createdAt").lean();
  if (!notices.length) return { updated: 0 };
  return mutateNotifications(principal, notices.map(notice => `${source}:${notice._id}:${new Date(notice.createdAt).getTime()}`), "read");
}
