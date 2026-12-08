import { mercadoPagoRequest } from "@/lib/mercado-pago";
import { marketplaceSettings, sellerCredentials } from "./marketplace";
import { reconcileTestPayment } from "./orders";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import type { Types } from "mongoose";
import { allowFinancialAction } from "./financial-rate";
import { releaseVerifiedTerminalReservation } from "./reservation-release";
import { completeSearchIds, expiredPreference, RELEASE_WAIT_MS } from "./reservation-evidence";

export type OrderReadScope = { accountId: string } | { organizationId: Types.ObjectId } | { admin: true };
/** Only lookup payment IDs returned by the provider for the already-authorized order. */
export async function reconcileAuthorizedOrder(orderId: string, scope: OrderReadScope) {
  const settings=await marketplaceSettings();
  if(!settings||!/^[a-f0-9]{24}$/i.test(orderId))return "unavailable";
  const filter = "admin" in scope ? {} : scope;
  const order = await EventTicketOrderDB.findOne({ ...filter, _id: orderId, mode: settings.mode }).select("organizationId collectorId paymentId preferenceId expiresAt status");
  if (!order) return "not_found";
  if (!await allowFinancialAction("reconcile-order", String(order._id), 2)) return "rate_limited";
  const seller = await sellerCredentials(order.organizationId);
  if (!seller || seller.collectorId !== order.collectorId) return "unavailable";
  const params = new URLSearchParams({ external_reference: String(order._id), sort: "date_created", criteria: "desc", limit: "10" });
  const response = await mercadoPagoRequest("/v1/payments/search?" + params, seller.accessToken);
  if (!response.ok) return "unavailable";
  const data = await response.json();
  const searchIds = completeSearchIds(data, String(order._id));
  if (!searchIds) return "unavailable";
  const ids = new Set(searchIds);
  if (order.paymentId) ids.add(String(order.paymentId));
  if (ids.size > 3) return "unavailable";
  for (const id of ids) if (!await reconcileTestPayment(String(order._id), id)) return "unavailable";
  if (!order.paymentId && order.preferenceId && order.expiresAt.getTime() <= Date.now() - RELEASE_WAIT_MS) {
    const preference = await mercadoPagoRequest("/checkout/preferences/" + encodeURIComponent(order.preferenceId), seller.accessToken);
    if (preference.ok && expiredPreference(await preference.json(), String(order._id), order.preferenceId, order.expiresAt, Date.now())) {
      if (await releaseVerifiedTerminalReservation(String(order._id), searchIds)) return "released";
    }
  }
  return ids.size ? "checked" : "no_payment";
}
