/** Accept only exact monetary amounts from the authenticated provider. Never round a client quote. */
export function exactCents(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 999999.99) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && Math.abs(value * 100 - cents) < 0.000001 ? cents : null;
}
export type PaymentExpectation = { orderId: string; collectorId: string; grossCents: number; paymentId: string };
export function verifyPayment(value: unknown, expected: PaymentExpectation) {
  if (!value || typeof value !== "object") return null;
  const p = value as Record<string, unknown>;
  const identifier = (v: unknown) => typeof v === "string" && /^\d{1,30}$/.test(v) ? v : typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? String(v) : null;
  if (identifier(p.id) !== expected.paymentId || p.external_reference !== expected.orderId || identifier(p.collector_id) !== expected.collectorId || p.live_mode !== false || p.currency_id !== "BRL") return null;
  const grossCents = exactCents(p.transaction_amount);
  const refundedCents = exactCents(p.transaction_amount_refunded);
  const updated = typeof p.date_last_updated === "string" ? Date.parse(p.date_last_updated) : NaN;
  if (grossCents === null || refundedCents === null || refundedCents > grossCents || !Number.isFinite(updated) || typeof p.status !== "string" || !["approved","pending","in_process","authorized","rejected","cancelled","refunded","charged_back","in_mediation"].includes(p.status)) return null;
  const approved = typeof p.date_approved === "string" ? Date.parse(p.date_approved) : NaN;
  return { status: p.status, grossCents, refundedCents, providerUpdatedAt: new Date(updated), approvedAt: Number.isFinite(approved) ? new Date(approved) : null, amountMatches: grossCents === expected.grossCents };
}
