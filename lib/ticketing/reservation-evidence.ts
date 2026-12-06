export const RELEASE_WAIT_MS = 24 * 60 * 60_000;
export const RELEASE_CONFIRMATION_MS = 15 * 60_000;
type Observation = { _id: unknown; status: unknown; issue: unknown; grossCents: unknown; refundedCents: unknown };
/** Complete provider search and matching persisted observations are both required. */
export function completeSearchIds(value: unknown, orderId: string): string[] | null {
  if (!value || typeof value !== "object") return null;
  const data = value as {results?: unknown; paging?: {total?: unknown}};
  if (!Array.isArray(data.results) || !Number.isSafeInteger(data.paging?.total) || data.paging?.total !== data.results.length || data.results.length > 3) return null;
  const ids: string[] = [];
  for (const row of data.results) {
    if (!row || row.external_reference !== orderId) return null;
    const id = typeof row.id === "string" ? row.id : Number.isSafeInteger(row.id) ? String(row.id) : "";
    if (!/^[1-9]\\d{0,29}$/.test(id) || ids.includes(id)) return null;
    ids.push(id);
  }
  return ids.sort();
}
export function terminalReservationEvidence(ids: string[], rows: Observation[], grossCents: number): string | null {
  if (rows.length !== ids.length || ids.length > 3 || new Set(ids).size !== ids.length) return null;
  if (!rows.every(row => ids.includes(String(row._id)) && (row.status === "rejected" || row.status === "cancelled") && row.issue === "none" && row.grossCents === grossCents && row.refundedCents === 0)) return null;
  if (new Set(rows.map(row => String(row._id))).size !== ids.length) return null;
  return "terminal:" + [...ids].sort().join(",");
}
export function expiredPreference(value: unknown, orderId: string, preferenceId: string, expiresAt: Date, now: number): boolean {
  if (!value || typeof value !== "object" || !Number.isFinite(expiresAt.getTime())) return false;
  const row = value as Record<string, unknown>;
  const end = typeof row.expiration_date_to === "string" ? Date.parse(row.expiration_date_to) : NaN;
  return row.id === preferenceId && row.external_reference === orderId && row.expires === true && Number.isFinite(end) && end <= expiresAt.getTime() && expiresAt.getTime() <= now - RELEASE_WAIT_MS;
}
