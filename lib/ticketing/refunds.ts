import { ticketValue } from "@/lib/ticketing/settings";
import {queueOrderNotice} from "./notices";
import { randomUUID } from "node:crypto";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { mercadoPagoRequest } from "@/lib/mercado-pago";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import { marketplaceSettings, sellerCredentials, isSellerOwner, type Scope } from "./marketplace";
import { verifyPayment } from "./payment-verification";
import { reconcileTestPayment } from "./orders";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import {orderSeatIds} from "./order-seats";
const unused = { status: "issued" };
export async function requestRefund(id: string, accountId: string, reason: string) {
  const settings=await marketplaceSettings();if(!settings)return false;
  return withDbTransaction(async session => {
    const order = await EventTicketOrderDB.findOne({ _id: id, accountId, mode: settings.mode, status: "approved", financialReview: { $ne: true }, refundState: { $in: [null,"none"] } }).session(session);
    if (!order) return false;
    if (!await GuestAccountDB.exists({ _id: accountId, active: { $ne: false }, emailVerified: true }).session(session)) return false;
    await EventDB.updateOne({ _id: order.eventId, organizationId: order.organizationId }, { $inc: { guestQuotaGuard: 1 } }, { session });
    if (await EventTicketDB.countDocuments({_id:{$in:orderSeatIds(order)},orderId:order._id,accountId,$or:[{holderAccountId:null},{holderAccountId:accountId}],...unused}).session(session)!==orderSeatIds(order).length) return false;
    const saved = await EventTicketOrderDB.updateOne({ _id: order._id, refundState: { $in: [null,"none"] }, status: "approved" }, { $set: { refundState: "requested", refundRequestedAt: new Date(), refundReason: reason } }, { session });
    if(saved.modifiedCount===1)await queueOrderNotice("refund_requested",order,session);
    return saved.modifiedCount === 1;
  });
}
export async function approveRefund(id: string, scope: Scope) {
  const settings=await marketplaceSettings();if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_REFUNDS_TEST_ENABLED":"TICKETING_REFUNDS_ENABLED"))!=="true"||!await isSellerOwner(scope))return "unavailable";
  const initial = await EventTicketOrderDB.findOne({ _id: id, organizationId: scope.organizationId, mode: settings.mode, status: "approved", refundState: "requested", financialReview: { $ne: true } });
  if (!initial || typeof initial.paymentId !== "string" || !/^\d{1,30}$/.test(initial.paymentId)) return "conflict";
  const seller = await sellerCredentials(scope.organizationId);
  if (!seller || seller.collectorId !== initial.collectorId) return "unavailable";
  const response = await mercadoPagoRequest("/v1/payments/" + initial.paymentId, seller.accessToken);
  if (!response.ok) return "unavailable";
  const payment = verifyPayment(await response.json(), { orderId: String(initial._id), collectorId: initial.collectorId, paymentId: initial.paymentId, grossCents: initial.grossCents,mode:settings.mode });
  if (!payment || !payment.amountMatches || payment.status !== "approved" || payment.refundedCents !== 0) return "conflict";
  const key = randomUUID();
  const locked = await withDbTransaction(async session => {
    if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }).session(session)) return false;
    await EventDB.updateOne({ _id: initial.eventId, organizationId: scope.organizationId }, { $inc: { guestQuotaGuard: 1 } }, { session });
    if (await EventTicketDB.countDocuments({_id:{$in:orderSeatIds(initial)},eventId:initial.eventId,orderId:initial._id,accountId:initial.accountId,...unused}).session(session)!==orderSeatIds(initial).length) return false;
    const row = await EventTicketOrderDB.updateOne({ _id: initial._id, organizationId: scope.organizationId, status: "approved", paymentId: initial.paymentId, refundState: "requested", financialReview: { $ne: true }, refundedCents: 0 }, { $set: { refundState: "submitting", refundKey: key, financialReview: true, reviewReason: "refund_pending", nextReconcileAt: new Date() } }, { session });
    if (row.modifiedCount !== 1) return false;
    await queueOrderNotice("refund_submitted",initial,session);
    await recordAudit({ actorId: scope.userId, organizationId: scope.organizationId, role: "organizer", resourceId: initial._id, action: "ticket.refund.submit" }, session);
    return true;
  });
  if (!locked) return "conflict";
  // Only one request is sent. If the provider response is lost, reconcile rather than charging/refunding twice.
  try {
    await mercadoPagoRequest("/v1/payments/" + initial.paymentId + "/refunds", seller.accessToken, { method: "POST", body: "{}" }, key);
    await reconcileTestPayment(id, initial.paymentId);
  } catch { /* no success inferred from transport */ }
  const current = await EventTicketOrderDB.findById(id).select("refundState");
  if (current?.refundState === "confirmed") return "confirmed";
  await EventTicketOrderDB.updateOne({ _id: id, refundState: "submitting", refundKey: key }, { $set: { refundState: "review", nextReconcileAt: new Date() } });
  return "review";
}
