import { mercadoPagoRequest } from "@/lib/mercado-pago";
import { marketplaceSettings, sellerCredentials } from "./marketplace";
import { reconcileTestPayment } from "./orders";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import type { Types } from "mongoose";
import { allowFinancialAction } from "./financial-rate";
import { releaseVerifiedEmptyReservation } from "./reservation-release";

export type OrderReadScope = { accountId: string } | { organizationId: Types.ObjectId } | { admin: true };
/** Only lookup payment IDs returned by the provider for the already-authorized order. */
export async function reconcileAuthorizedOrder(orderId: string, scope: OrderReadScope) {
  if (!marketplaceSettings() || !/^[a-f0-9]{24}$/i.test(orderId)) return "unavailable";
  const filter = "admin" in scope ? {} : scope;
  const order = await EventTicketOrderDB.findOne({ ...filter, _id: orderId, mode: "test" }).select("organizationId collectorId paymentId preferenceId expiresAt status");
  if (!order) return "not_found";
  if (!await allowFinancialAction("reconcile-order", String(order._id), 2)) return "rate_limited";
  const seller = await sellerCredentials(order.organizationId);
  if (!seller || seller.collectorId !== order.collectorId) return "unavailable";
  const params = new URLSearchParams({ external_reference: String(order._id), sort: "date_created", criteria: "desc", limit: "10" });
  const response = await mercadoPagoRequest("/v1/payments/search?" + params, seller.accessToken);
  if (!response.ok) return "unavailable";
  const data = await response.json();
  if (!Array.isArray(data.results) || data.results.length > 10 || typeof data.paging?.total !== "number" || data.paging.total > 10) return "unavailable";
  const ids = new Set<string>();
  if (order.paymentId) ids.add(String(order.paymentId));
  for (const payment of data.results) {
    if (payment?.external_reference !== String(order._id)) return "unavailable";
    const id = typeof payment.id === "string" ? payment.id : Number.isSafeInteger(payment.id) ? String(payment.id) : "";
    if (!/^\d{1,30}$/.test(id)) return "unavailable";
    ids.add(id);
  }
  // Bound external calls. Never conclude that an empty search means a reservation is safe to release.
  if (ids.size > 3) return "unavailable";
  for (const id of ids) if (!await reconcileTestPayment(String(order._id), id)) return "unavailable";
  if (!ids.size && data.paging.total === 0 && order.preferenceId && order.expiresAt.getTime() <= Date.now() - 86400000) {
    const preference = await mercadoPagoRequest("/checkout/preferences/" + encodeURIComponent(order.preferenceId), seller.accessToken);
    if (preference.ok) {
      const details = await preference.json();
      if (details.id === order.preferenceId && details.external_reference === String(order._id) && details.expires === true && typeof details.expiration_date_to === "string" && Date.parse(details.expiration_date_to) <= order.expiresAt.getTime() && Date.parse(details.expiration_date_to) <= Date.now() - 86400000) {
        if (await releaseVerifiedEmptyReservation(String(order._id))) return "released";
      }
    }
  }
  return ids.size ? "checked" : "no_payment";
}
