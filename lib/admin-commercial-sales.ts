import type { PipelineStage } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";

type Sale = { id: string; customer: string; organization: string; plan: string; kind: string; date: Date; gross: number; refund: number; status: string };
type Summary = { gross: number; refunds: number; count: number; buyers: number; unverified: number };
type Row = { summary: Summary[]; recent: Sale[]; monthly: { _id: string; value: number }[]; byKind: { _id: string; count: number; gross: number }[] };
const zero: Summary = { gross: 0, refunds: 0, count: 0, buyers: 0, unverified: 0 };
const monthFormat = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });

function commercialPipeline(now: Date, summaryOnly: boolean) {
  const today = dateStringInTimeZone(DEFAULT_TIME_ZONE, now);
  const calendar = new Date(today + "T00:00:00Z");
  const year = calendar.getUTCFullYear(), month = calendar.getUTCMonth();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 5 + index, 1));
    return { key: date.toISOString().slice(0, 7), label: monthFormat.format(date).replace(".", "") };
  });
  const first = parseEventDateTime(months[0].key + "-01", "00:00")!;
  const currentMonth = parseEventDateTime(today.slice(0, 7) + "-01", "00:00")!;
  const pipeline: PipelineStage[] = [
    { $match: { mode: "production", kind: "charge_approved", providerPaymentId: { $type: "string", $ne: "" } } },
    { $sort: { createdAt: 1, _id: 1 } },
    { $group: { _id: "$providerPaymentId", bookedAt: { $first: "$createdAt" }, gross: { $first: "$amountCents" },
      orderId: { $first: "$orderId" }, organizationId: { $first: "$organizationId" } } },
    { $lookup: { from: CheckoutChargeDB.collection.name, localField: "_id", foreignField: "providerPaymentId",
      pipeline: [{ $match: { mode: "production" } }, { $project: { paidAt: 1, checkoutId: 1, status: 1, refundedAmountCents: 1 } }], as: "charge" } },
    { $set: { charge: { $first: "$charge" } } },
    { $set: { date: { $ifNull: ["$charge.paidAt", "$bookedAt"] },
      refund: { $cond: [{ $in: ["$charge.status", ["refunded", "charged_back"]] }, "$gross",
        { $min: ["$gross", { $max: [0, { $ifNull: ["$charge.refundedAmountCents", 0] }] }] }] } } },
    { $match: { date: { $gte: summaryOnly ? currentMonth : first, $lte: now } } },
  ];
  const summary: PipelineStage.FacetPipelineStage[] = [
    { $match: { date: { $gte: currentMonth } } },
    { $group: { _id: null, gross: { $sum: "$gross" }, refunds: { $sum: "$refund" }, count: { $sum: 1 },
      buyerIds: { $addToSet: "$organizationId" }, unverified: { $sum: { $cond: [{ $eq: ["$charge.checkoutId", "$orderId"] }, 0, 1] } } } },
    { $project: { _id: 0, gross: 1, refunds: 1, count: 1, unverified: 1, buyers: { $size: { $setDifference: ["$buyerIds", [null]] } } } },
  ];
  if (summaryOnly) return { pipeline: [...pipeline, ...summary], months };
  pipeline.push(
    { $lookup: { from: CheckoutOrderDB.collection.name, localField: "orderId", foreignField: "_id",
      pipeline: [{ $match: { mode: "production" } }, { $project: { planName: 1, kind: 1, buyerId: 1 } }], as: "order" } },
    { $set: { order: { $first: "$order" } } },
    { $facet: {
      summary,
      monthly: [{ $group: { _id: { $dateToString: { format: "%Y-%m", date: "$date", timezone: DEFAULT_TIME_ZONE } }, value: { $sum: "$gross" } } }],
      byKind: [{ $match: { date: { $gte: currentMonth } } }, { $group: { _id: { $ifNull: ["$order.kind", "unknown"] }, count: { $sum: 1 }, gross: { $sum: "$gross" } } }],
      recent: [
        { $sort: { date: -1, _id: -1 } }, { $limit: 10 },
        { $lookup: { from: UserDB.collection.name, localField: "order.buyerId", foreignField: "_id", pipeline: [{ $project: { name: 1 } }], as: "buyer" } },
        { $lookup: { from: OrganizationDB.collection.name, localField: "organizationId", foreignField: "_id", pipeline: [{ $project: { name: 1 } }], as: "org" } },
        { $project: { _id: 0, id: "$_id", customer: { $ifNull: [{ $first: "$buyer.name" }, "Comprador não identificado"] },
          organization: { $ifNull: [{ $first: "$org.name" }, "Organização não identificada"] },
          plan: { $ifNull: ["$order.planName", "Oferta não identificada"] }, kind: { $ifNull: ["$order.kind", "unknown"] },
          date: 1, gross: 1, refund: 1, status: { $ifNull: ["$charge.status", "unverified"] } } },
      ],
    } },
  );
  return { pipeline, months };
}

export async function getCommercialSummary(now = new Date()) {
  await dbConnect();
  const { pipeline } = commercialPipeline(now, true);
  const [summary] = await BillingLedgerDB.aggregate<Summary>(pipeline);
  return summary ?? zero;
}

export async function getCommercialSales(now = new Date()) {
  await dbConnect();
  const { pipeline, months } = commercialPipeline(now, false);
  const [row] = await BillingLedgerDB.aggregate<Row>(pipeline);
  const values = new Map((row?.monthly ?? []).map(entry => [entry._id, entry.value]));
  return { summary: row?.summary[0] ?? zero, recent: row?.recent ?? [], byKind: row?.byKind ?? [],
    monthly: months.map(entry => ({ label: entry.label, value: values.get(entry.key) ?? 0 })) };
}
