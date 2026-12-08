import {ticketMarketplaceMode} from "./marketplace-mode";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import type { Types } from "mongoose";
type Totals = { approvedGross: number; commission: number; providerFees: number; net: number; pending: number; released: number; unknown: number; missingFees: number; refunds: number; disputes: number; review: number };
export async function ticketFinancialSummary(organizationId?: Types.ObjectId) {
  const approved = { $and: [{ $eq: ["$status","approved"] }, { $ne: ["$financialReview",true] }] };
  const knownNet = { $and: [approved, { $isNumber: "$netCents" }] };
  const knownFees = { $and: [approved, { $isNumber: "$providerFeeCents" }] };
  const sumIf = (condition: object, value: string | number) => ({ $sum: { $cond: [condition,value,0] } });
  const [row] = await EventTicketOrderDB.aggregate<Totals>([
    { $match: { mode: ticketMarketplaceMode(), ...(organizationId ? { organizationId } : {}) } },
    { $group: { _id: null,
      approvedGross: sumIf(approved,"$grossCents"),
      commission: sumIf(approved,"$feeCents"),
      providerFees: sumIf(knownFees,"$providerFeeCents"),
      net: sumIf(knownNet,"$netCents"),
      pending: sumIf({ $and: [knownNet,{ $eq: ["$releaseStatus","pending"] }] },"$netCents"),
      released: sumIf({ $and: [knownNet,{ $eq: ["$releaseStatus","released"] }] },"$netCents"),
      unknown: sumIf({ $and: [approved,{ $or: [{ $not: [{ $isNumber: "$netCents" }] },{ $not: [{ $in: ["$releaseStatus",["pending","released"]] }] }] }] },1),
      missingFees: sumIf({ $and: [approved,{ $not: [{ $isNumber: "$providerFeeCents" }] }] },1),
      refunds: { $sum: { $ifNull: ["$refundedCents",0] } },
      disputes: sumIf({ $in: ["$status",["charged_back","in_mediation"]] },"$grossCents"),
      review: sumIf({ $or: [{ $eq: ["$financialReview",true] },{ $in: ["$refundState",["requested","submitting","review"]] }] },1),
    } },
  ]);
  return row ?? { approvedGross:0,commission:0,providerFees:0,net:0,pending:0,released:0,unknown:0,missingFees:0,refunds:0,disputes:0,review:0 };
}
