import type { PipelineStage } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import EventDB from "@/models/EventDB";
import OrganizationDB from "@/models/OrganizationDB";
import PaymentDB from "@/models/PaymentDB";
import SubscriptionDB from "@/models/SubscriptionDB";

export const dashboardPeriods = [7, 30, 90] as const;
export type DashboardDays = (typeof dashboardPeriods)[number];
type Period = "current" | "previous";
type CountRow = { _id: Period; count: number };
type MonthRow = { _id: string; value: number };
type FinancialRow = {
  _id: Period; approvals: number; gross: number; refunds: number; pending: number; unverified: number; sold: number;
};
type CreditSlice = { label: string; count: number };

const zeroFinance = { approvals: 0, gross: 0, refunds: 0, pending: 0, unverified: 0, sold: 0 };
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });

export function dashboardDateRanges(days: DashboardDays, now: Date) {
  const today = dateStringInTimeZone(DEFAULT_TIME_ZONE, now);
  const calendar = new Date(`${today}T00:00:00Z`);
  const { year, month, day } = {
    year: calendar.getUTCFullYear(), month: calendar.getUTCMonth(), day: calendar.getUTCDate(),
  };
  const dateKey = (date: Date) => date.toISOString().slice(0, 10);
  const startOfDay = (date: string) => parseEventDateTime(date, "00:00")!;
  const start = startOfDay(dateKey(new Date(Date.UTC(year, month, day - days))));
  const previousStart = startOfDay(dateKey(new Date(Date.UTC(year, month, day - days * 2))));
  const end = startOfDay(today);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 5 + index, 1));
    return { key: dateKey(date).slice(0, 7), label: monthLabel.format(date).replace(".", "") };
  });
  const chartStart = startOfDay(`${months[0].key}-01`);
  const queryStart = chartStart < previousStart ? chartStart : previousStart;
  return { start, previousStart, end, months, chartStart, queryStart };
}

function forPeriod(rows: CountRow[], period: Period) {
  return rows.find((row) => row._id === period)?.count ?? 0;
}

function monthlySeries(months: { key: string; label: string }[], rows: MonthRow[]) {
  const values = new Map(rows.map((row) => [row._id, row.value]));
  return months.map(({ key, label }) => ({ label, value: values.get(key) ?? 0 }));
}

function monthOf(field: string) {
  return { $dateToString: { format: "%Y-%m", date: field, timezone: DEFAULT_TIME_ZONE } };
}

function financeQuery(ranges: ReturnType<typeof dashboardDateRanges>): PipelineStage[] {
  const { start, previousStart, end, chartStart, queryStart } = ranges;
  const period = { $cond: [{ $gte: ["$date", start] }, "current", "previous"] };
  return [
    { $match: { mode: "production", kind: "charge_approved", providerPaymentId: { $type: "string", $ne: "" } } },
    { $sort: { createdAt: 1, _id: 1 } },
    { $group: {
      _id: "$providerPaymentId", bookedAt: { $first: "$createdAt" }, gross: { $first: "$amountCents" },
      orderId: { $first: "$orderId" }, organizationId: { $first: "$organizationId" },
    } },
    { $lookup: {
      from: CheckoutChargeDB.collection.name,
      localField: "_id", foreignField: "providerPaymentId",
      pipeline: [
        { $match: { mode: "production" } },
        { $project: { paidAt: 1, checkoutId: 1, status: 1, refundedAmountCents: 1 } },
      ],
      as: "charge",
    } },
    { $set: { charge: { $first: "$charge" } } },
    { $set: { date: { $ifNull: ["$charge.paidAt", "$bookedAt"] } } },
    { $match: { date: { $gte: queryStart, $lt: end } } },
    { $facet: {
      totals: [
        { $match: { date: { $gte: previousStart } } },
        { $lookup: {
          from: CheckoutOrderDB.collection.name, localField: "orderId", foreignField: "_id",
          pipeline: [{ $match: { mode: "production", kind: "package" } }, { $project: { eventLimit: 1 } }],
          as: "pack",
        } },
        { $group: {
          _id: period,
          approvals: { $sum: 1 },
          gross: { $sum: "$gross" },
          refunds: { $sum: { $cond: [
            { $in: ["$charge.status", ["refunded", "charged_back"]] }, "$gross",
            { $min: ["$gross", { $max: [0, { $ifNull: ["$charge.refundedAmountCents", 0] }] }] },
          ] } },
          pending: { $sum: { $cond: [{ $eq: ["$charge.status", "in_mediation"] }, 1, 0] } },
          unverified: { $sum: { $cond: [{ $eq: ["$charge.checkoutId", "$orderId"] }, 0, 1] } },
          sold: { $sum: { $ifNull: [{ $first: "$pack.eventLimit" }, 0] } },
        } },
      ],
      monthly: [
        { $match: { date: { $gte: chartStart } } },
        { $group: { _id: monthOf("$date"), value: { $sum: "$gross" } } },
      ],
      converted: [
        { $match: { date: { $gte: previousStart } } },
        { $lookup: {
          from: OrganizationDB.collection.name, localField: "organizationId", foreignField: "_id",
          pipeline: [{ $project: { createdAt: 1 } }], as: "organization",
        } },
        { $unwind: "$organization" },
        { $match: { $expr: { $and: [
          { $lte: ["$organization.createdAt", "$date"] },
          { $gte: ["$organization.createdAt", { $cond: [{ $gte: ["$date", start] }, start, previousStart] }] },
        ] } } },
        { $group: { _id: { period, organization: "$organizationId" } } },
        { $group: { _id: "$_id.period", count: { $sum: 1 } } },
      ],
    } },
  ];
}

function activityQuery(ranges: ReturnType<typeof dashboardDateRanges>): PipelineStage[] {
  const { start, previousStart, end } = ranges;
  const period = { $cond: [{ $gte: ["$createdAt", start] }, "current", "previous"] };
  return [
    { $match: {
      mode: "production", kind: { $in: ["credit_consumed", "publication_activated"] },
      createdAt: { $gte: previousStart, $lt: end },
    } },
    { $set: { credits: { $ifNull: ["$metadata.creditsConsumed", 1] } } },
    { $facet: {
      consumed: [
        { $match: { kind: "credit_consumed" } },
        { $group: { _id: period, count: { $sum: "$credits" } } },
      ],
      published: [
        { $match: { kind: "publication_activated", eventId: { $type: "objectId" } } },
        { $group: { _id: { period, event: "$eventId" } } },
        { $group: { _id: "$_id.period", count: { $sum: 1 } } },
      ],
      distribution: [
        { $match: { kind: "credit_consumed", createdAt: { $gte: start } } },
        { $set: { allocations: { $cond: [
          { $gt: [{ $size: { $ifNull: ["$metadata.allocations", []] } }, 0] },
          "$metadata.allocations",
          [{ chargeId: "$chargeId", credits: "$credits" }],
        ] } } },
        { $unwind: "$allocations" },
        { $set: { creditId: { $convert: { input: "$allocations.chargeId", to: "objectId", onNull: null, onError: null } } } },
        { $group: { _id: "$creditId", count: { $sum: "$allocations.credits" } } },
        { $lookup: {
          from: CheckoutChargeDB.collection.name, localField: "_id", foreignField: "_id",
          pipeline: [{ $match: { mode: "production" } }, { $project: { checkoutId: 1 } }], as: "charge",
        } },
        { $lookup: {
          from: CheckoutOrderDB.collection.name, localField: "charge.checkoutId", foreignField: "_id",
          pipeline: [{ $match: { mode: "production", kind: "package" } }, { $project: { planName: 1 } }], as: "pack",
        } },
        { $group: { _id: { $ifNull: [{ $first: "$pack.planName" }, "Pacote sem identificação"] }, count: { $sum: "$count" } } },
        { $sort: { count: -1, _id: 1 } },
        { $project: { _id: 0, label: "$_id", count: 1 } },
      ],
    } },
  ];
}

function activeInvites(now: Date) {
  return EventDB.aggregate<{ count: number }>([
    { $match: {
      published: true, archivedAt: null,
      "billingGrant.mode": { $ne: "test" },
      "billingGrant.status": { $in: [null, "active"] },
      $or: [{ "billingGrant.kind": "package" }, { "billingGrant.validUntil": null }, { "billingGrant.validUntil": { $gt: now } }],
    } },
    { $lookup: {
      from: SubscriptionDB.collection.name, localField: "organizationId", foreignField: "organizationId",
      pipeline: [
        { $match: { revokedAt: null, expiresAt: { $gt: now }, status: { $ne: "past_due" }, pastDueAt: null } },
        { $project: { _id: 1 } },
      ], as: "subscription",
    } },
    { $lookup: {
      from: CheckoutChargeDB.collection.name, localField: "billingGrant.chargeId", foreignField: "_id",
      let: { organization: "$organizationId" },
      pipeline: [
        { $match: { mode: "production", status: "approved", $expr: { $eq: ["$organizationId", "$$organization"] } } },
        { $project: { _id: 1 } },
      ], as: "package",
    } },
    { $match: { $or: [
      { billingGrant: null },
      { "billingGrant.kind": "monthly", "subscription.0": { $exists: true } },
      { "billingGrant.kind": "package", "package.0": { $exists: true } },
    ] } },
    { $count: "count" },
  ]);
}

export async function activeSubscriptions(now: Date) {
  await dbConnect();
  return SubscriptionDB.aggregate<{ count: number }>([
    { $match: {
      status: { $in: ["active", "cancellation_scheduled"] }, revokedAt: null, pastDueAt: null,
      startedAt: { $lte: now }, expiresAt: { $gt: now }, providerSubscriptionId: { $type: "string", $ne: "" },
    } },
    { $lookup: {
      from: CheckoutOrderDB.collection.name,
      localField: "providerSubscriptionId", foreignField: "providerResourceId",
      let: { organization: "$organizationId" },
      pipeline: [
        { $match: { mode: "production", kind: "monthly", $expr: { $eq: ["$organizationId", "$$organization"] } } },
        { $limit: 1 },
        { $project: { _id: 1 } },
      ], as: "orders",
    } },
    { $match: { "orders.0": { $exists: true } } },
    { $count: "count" },
  ]);
}

export async function getAdminDashboardMetrics(days: DashboardDays, now = new Date()) {
  await dbConnect();
  const ranges = dashboardDateRanges(days, now);
  const { start, previousStart, end, chartStart, queryStart, months } = ranges;
  const [financeRows, activityRows, organizationRows, activeEvents, subscriptions, manual] = await Promise.all([
    BillingLedgerDB.aggregate<{ totals: FinancialRow[]; monthly: MonthRow[]; converted: CountRow[] }>(financeQuery(ranges)),
    BillingLedgerDB.aggregate<{ consumed: CountRow[]; published: CountRow[]; distribution: CreditSlice[] }>(activityQuery(ranges)),
    OrganizationDB.aggregate<{ totals: CountRow[]; monthly: MonthRow[] }>([
      { $match: { createdAt: { $gte: queryStart, $lt: end } } },
      { $facet: {
        totals: [
          { $match: { createdAt: { $gte: previousStart } } },
          { $group: { _id: { $cond: [{ $gte: ["$createdAt", start] }, "current", "previous"] }, count: { $sum: 1 } } },
        ],
        monthly: [
          { $match: { createdAt: { $gte: chartStart } } },
          { $group: { _id: monthOf("$createdAt"), value: { $sum: 1 } } },
        ],
      } },
    ]),
    activeInvites(now),
    activeSubscriptions(now),
    PaymentDB.aggregate<{ cents: number; count: number }>([
      { $match: { receivedAt: { $gte: start, $lt: end } } },
      { $group: { _id: null, cents: { $sum: "$amountCents" }, count: { $sum: 1 } } },
    ]),
  ]);

  const finance = financeRows[0];
  const activity = activityRows[0];
  const organizations = organizationRows[0];
  const period = (key: Period) => ({
    finance: finance.totals.find((row) => row._id === key) ?? zeroFinance,
    organizations: forPeriod(organizations.totals, key),
    converted: forPeriod(finance.converted, key),
    consumption: forPeriod(activity.consumed, key),
    published: forPeriod(activity.published, key),
  });
  const distribution = activity.distribution.slice(0, 5);
  const otherCredits = activity.distribution.slice(5).reduce((sum, row) => sum + row.count, 0);
  if (otherCredits > 0) distribution.push({ label: "Demais planos", count: otherCredits });

  return {
    start, previousStart, end,
    current: period("current"), previous: period("previous"),
    revenueByMonth: monthlySeries(months, finance.monthly),
    organizationsByMonth: monthlySeries(months, organizations.monthly),
    distribution,
    activeEvents: activeEvents[0]?.count ?? 0,
    activeSubscriptions: subscriptions[0]?.count ?? 0,
    manual: manual[0] ?? { cents: 0, count: 0 },
  };
}
