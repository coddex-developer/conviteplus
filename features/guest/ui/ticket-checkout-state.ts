export type CheckoutLine = { lotId: string; name: string; quantity: number; priceCents: number };
export type CouponQuote = { code: string; prices: Record<string, number> };
export function readCouponQuote(value: unknown, lines: CheckoutLine[], multiple: boolean): CouponQuote | null {
  if (!value || typeof value !== "object") return null;
  const data = value as { code?: unknown; unitPriceCents?: unknown; lines?: { lotId?: unknown; unitPriceCents?: unknown }[] };
  if (typeof data.code !== "string" || !data.code || data.code.length > 32) return null;
  if (multiple && (!Array.isArray(data.lines) || data.lines.length !== lines.length || data.lines.some(row => !row || typeof row !== "object") || new Set(data.lines.map(row => row.lotId)).size !== lines.length)) return null;
  const prices: Record<string, number> = {};
  for (const line of lines) {
    const price = multiple ? data.lines?.find(row => row.lotId === line.lotId)?.unitPriceCents : data.unitPriceCents;
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price < 0 || price > line.priceCents || line.priceCents > 0 && price === 0) return null;
    prices[line.lotId] = price;
  }
  return { code: data.code, prices };
}
export function checkoutRequest(lines: CheckoutLine[], multiple: boolean, quote: CouponQuote | null, waitlistOfferId?: string) {
  if (!lines.length || lines.length > 10 || new Set(lines.map(line => line.lotId)).size !== lines.length || lines.some(line => !/^[a-f0-9]{24}$/i.test(line.lotId) || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 10 || !Number.isSafeInteger(line.priceCents) || line.priceCents < 0)) return null;
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0), total = lines.reduce((sum, line) => sum + line.quantity * line.priceCents, 0);
  if (quantity > 10 || total > 99999999) return null;
  if (waitlistOfferId !== undefined && (!/^[a-f0-9]{24}$/i.test(waitlistOfferId) || lines.length !== 1 || quantity !== 1)) return null;
  if (quote && (typeof quote.code !== "string" || !quote.code || quote.code.length > 32 || lines.some(line => { const price = quote.prices[line.lotId]; return !Number.isSafeInteger(price) || price < 0 || price > line.priceCents || line.priceCents > 0 && price === 0; }))) return null;
  const offer = waitlistOfferId ? { waitlistOfferId } : {};
  if (total === 0) return lines.length === 1 && quantity === 1 ? { suffix: "/ticket", body: { action: "issue", lotId: lines[0].lotId, ...offer }, paid: false } : null;
  if (!multiple && lines.length !== 1) return null;
  const items = lines.map(line => ({ lotId: line.lotId, quantity: line.quantity, expectedPriceCents: quote?.prices[line.lotId] ?? line.priceCents }));
  return { suffix: "/ticket-order", body: { ...(multiple || waitlistOfferId ? { lines: items } : items[0]), ...(quote ? { coupon: quote.code } : {}), ...offer }, paid: true };
}
