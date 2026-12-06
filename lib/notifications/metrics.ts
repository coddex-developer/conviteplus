import { NOTIFICATION_CATALOG, FUNNEL_TYPES } from "@/lib/notifications/catalog";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import EventDB from "@/models/EventDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";

const WINDOW_MS = 7 * 86_400_000;

type Mode = "test" | "production";

/** Contagens reais por estado e tipo; ambientes de teste e produção nunca são misturados. */
export async function getAutomationOverview(mode: Mode, days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const match = { mode, createdAt: { $gte: since } };
  const [byStatus, byType, lastRuns] = await Promise.all([
    NotificationOutboxDB.aggregate<{ _id: string; count: number }>([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    NotificationOutboxDB.aggregate<{ _id: { type: string; status: string }; count: number }>([
      { $match: match }, { $group: { _id: { type: "$type", status: "$status" }, count: { $sum: 1 } } },
    ]),
    NotificationOutboxDB.aggregate<{ _id: string; sentAt: Date }>([
      { $match: { mode, status: "accepted" } }, { $group: { _id: "$type", sentAt: { $max: "$sentAt" } } },
    ]),
  ]);
  const totals = Object.fromEntries(byStatus.map((row) => [row._id, row.count]));
  const perType: Record<string, Record<string, number>> = {};
  for (const row of byType) (perType[row._id.type] ??= {})[row._id.status] = row.count;
  return { totals, perType, lastRun: Object.fromEntries(lastRuns.map((row) => [row._id, row.sentAt])) };
}

/**
 * Funil: denominador = mensagens aceitas pelo SMTP no período; conversão atribuída = marco real alcançado em até
 * 7 dias depois do envio. É atribuição por proximidade, não prova de causalidade; não usa pixels de abertura.
 */
export async function getFunnelMetrics(mode: Mode, days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const result: Record<string, { sent: number; converted: number; cancelled: number; suppressed: number }> = {};
  for (const type of FUNNEL_TYPES) {
    const rows = await NotificationOutboxDB.find({ mode, type, status: "accepted", sentAt: { $gte: since } })
      .select("organizationId eventId sentAt").sort({ sentAt: -1 }).limit(500).lean();
    let converted = 0;
    for (const row of rows) {
      if (!row.sentAt) continue;
      const until = new Date(row.sentAt.getTime() + WINDOW_MS);
      const reached = type === "signup_no_invite"
        ? await EventDB.exists({ organizationId: row.organizationId, createdAt: { $gte: row.sentAt, $lte: until } })
        : type === "checkout_abandoned"
          ? await CheckoutChargeDB.exists({ organizationId: row.organizationId, mode, status: "approved", paidAt: { $gte: row.sentAt, $lte: until } })
          : await EventPublicationDB.exists({ eventId: row.eventId, createdAt: { $gte: row.sentAt, $lte: until } });
      if (reached) converted++;
    }
    const [cancelled, suppressed] = await Promise.all([
      NotificationOutboxDB.countDocuments({ mode, type, status: "cancelled", createdAt: { $gte: since } }),
      NotificationOutboxDB.countDocuments({ mode, type, status: "suppressed", createdAt: { $gte: since } }),
    ]);
    result[type] = { sent: rows.length, converted, cancelled, suppressed };
  }
  return result;
}

export const CATALOG_TYPES = Object.keys(NOTIFICATION_CATALOG);
