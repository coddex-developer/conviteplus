import { test } from "vitest";
import assert from "node:assert/strict";
import { guestFilterDate, guestListHref, guestEventFilter, guestEventTime, needsGuestResponse, sortGuestEvents, groupWalletTickets, guestListReturnTo, ticketCatalogReturnTo } from "@/features/guest/ui/guest-presentation";
import { checkoutRequest, readCouponQuote } from "@/features/guest/ui/ticket-checkout-state";
import { readGateAdmission } from "@/lib/ticketing/gate-client";

const free = { lotId: "670000000000000000000001", name: "Cortesia", quantity: 1, priceCents: 0 };
const paid = { lotId: "670000000000000000000002", name: "Inteira", quantity: 2, priceCents: 2500 };
const offerId = "670000000000000000000009";
const now = Date.parse("2027-06-12T12:00:00Z");
const row = (id, date, status = "pending", extra = {}) => ({ _id: id, status, event: { eventName: id, dateOfEvent: date, timeOfEvent: "16:00", ...extra } });

test("guest next actions respect São Paulo dates, deadline and a stable order", () => {
  const future = row("next", "2027-06-12"), old = row("past", "2027-06-10");
  assert.equal(guestEventTime(future.event), Date.parse("2027-06-12T19:00:00Z"));
  assert.equal(guestEventTime({ dateOfEvent: "2027-02-30" }), Infinity);
  assert.equal(needsGuestResponse(future, now), true);
  for (const value of [old, row("closed", "2027-07-01", "pending", { deadlinePassed: true }), row("deadline", "2027-07-01", "maybe", { rsvpDeadline: "2027-06-12T11:00:00Z" }), row("yes", "2027-07-01", "confirmed")]) assert.equal(needsGuestResponse(value, now), false);
  assert.deepEqual(sortGuestEvents([old, row("late", "2028-01-01"), future, row("older", "2027-06-01")], now).map(item => item._id), ["next", "late", "past", "older"]);
  assert.equal(guestEventFilter("made-up"), "all");
});

test("wallet groups by event, puts future dates first and usable entries before historical tickets", () => {
  const ticket = (id, eventId, eventDate, usable) => ({ id, eventId, eventDate, eventTime: "16:00", usable });
  const result = groupWalletTickets([ticket("used", "next", "2027-06-12", false), ticket("old", "past", "2026-01-01", true), ticket("current", "next", "2027-06-12", true)], now);
  assert.deepEqual(result.map(group => group.eventId), ["next", "past"]);
  assert.deepEqual(result[0].tickets.map(item => item.id), ["current", "used"]);
});

test("return links preserve only internal, bounded list filters", () => {
  assert.equal(guestListReturnTo("/convidado/convites?q=Festa&status=pending&secret=drop"), "/convidado/convites?q=Festa&status=pending");
  assert.equal(ticketCatalogReturnTo("/ingressos?q=M%C3%BAsica&city=Recife&date=2027-06-12&token=drop"), "/ingressos?q=M%C3%BAsica&city=Recife&date=2027-06-12");
  for (const value of ["https://outside.invalid", "//outside.invalid", "/convidado/convites/../../admin", "/convidado/convites\\outside", null, "x".repeat(900)]) assert.equal(guestListReturnTo(value), "/convidado/convites");
  for (const value of ["//outside.invalid", "/ingressos/123", "/ingressos/../admin", "x".repeat(900)]) assert.equal(ticketCatalogReturnTo(value), "/ingressos");
});

test("free, paid and mixed confirmations preserve server price checks and one exclusive offered seat", () => {
  assert.deepEqual(checkoutRequest([free], false, null), { suffix: "/ticket", paid: false, body: { action: "issue", lotId: free.lotId } });
  assert.deepEqual(checkoutRequest([free, paid], true, null).body, { lines: [{ lotId: free.lotId, quantity: 1, expectedPriceCents: 0 }, { lotId: paid.lotId, quantity: 2, expectedPriceCents: 2500 }] });
  assert.equal(checkoutRequest([{ ...free, quantity: 2 }], true, null), null);
  assert.equal(checkoutRequest([free, paid], false, null), null);
  assert.equal(checkoutRequest([paid], true, null, offerId), null);
  assert.equal(checkoutRequest([free, { ...paid, quantity: 1 }], true, null, offerId), null);
  assert.equal(checkoutRequest([free], false, null, offerId).body.waitlistOfferId, offerId);
  assert.equal(checkoutRequest([{ ...paid, quantity: 1 }], false, null, offerId).body.lines[0].quantity, 1);
  assert.equal(checkoutRequest([free], false, null, "bad"), null);
  assert.equal(checkoutRequest([{ ...paid, quantity: 11 }], true, null), null);
  assert.equal(checkoutRequest([paid, paid], true, null), null);
});

test("coupon previews reject partial, duplicated, increased, negative and invented zero paid prices", () => {
  const lines = [free, paid];
  const valid = { code: "FESTA", lines: [{ lotId: free.lotId, unitPriceCents: 0 }, { lotId: paid.lotId, unitPriceCents: 2000 }] };
  const quote = readCouponQuote(valid, lines, true);
  assert.equal(checkoutRequest(lines, true, quote).body.lines[1].expectedPriceCents, 2000);
  for (const data of [null, {}, { ...valid, lines: valid.lines.slice(1) }, { ...valid, lines: [valid.lines[0], valid.lines[0]] }, ...[-1, 0, 2501, 1.5, "2000"].map(price => ({ ...valid, lines: [valid.lines[0], { lotId: paid.lotId, unitPriceCents: price }] }))]) assert.equal(readCouponQuote(data, lines, true), null);
  assert.equal(checkoutRequest([paid], true, { code: "FORGED", prices: { [paid.lotId]: 0 } }), null);
});

test("gate details require bounded presentation data and cannot turn an error into approval", () => {
  const data = { holderName: "Pessoa de teste", lotName: "Lote geral", ticketNumber: 2, checkedInAt: "2027-06-12T20:00:00Z", checkedInBy: "Operador de teste" };
  assert.deepEqual(readGateAdmission(data), data);
  for (const value of [null, { ...data, ticketNumber: 0 }, { ...data, ticketNumber: 11 }, { ...data, holderName: "" }, { ...data, checkedInAt: "invalid" }, { ...data, checkedInBy: "x".repeat(151) }]) assert.equal(readGateAdmission(value), null);
});

test("guest date filters preserve leap days and discard impossible calendar dates", () => {
  assert.equal(guestFilterDate(null), "");
  assert.equal(guestFilterDate("2026-02-31"), "");
  assert.equal(guestFilterDate("2028-02-29"), "2028-02-29");
  assert.equal(guestListHref("", "all", new URLSearchParams("from=2027-02-29&until=2028-02-29")),
    "/convidado/convites?until=2028-02-29");
});
