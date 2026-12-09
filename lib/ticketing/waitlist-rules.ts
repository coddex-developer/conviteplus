export const WAITLIST_OFFER_TTL_MS = 15 * 60_000;
export const WAITLIST_CHECK_MS = 60_000;
export const WAITLIST_BATCH_SIZE = 25;
export const WAITING_STATES = ["waiting", "notified"] as const;

export type GuestWaitlistState = {
  status: "waiting" | "offered" | "accepted" | "expired" | "withdrawn";
  joinedAt: string;
  offer: { id: string; lotId: string; priceCents: number; expiresAt: string } | null;
};
export type WaitlistViewRow = {
  status: string; joinedAt: Date; offerId?: unknown; offerLotId?: unknown;
  offerPriceCents?: number | null; offerExpiresAt?: Date | null;
};

/** Paid checkout needs its existing two-minute minimum window after acceptance. */
export function waitlistOfferDeadline(now: Date, boundaries: Date[], paid: boolean): Date | null {
  const times = boundaries.map(value => value.getTime());
  if (!Number.isFinite(now.getTime()) || !times.length || times.some(value => !Number.isFinite(value))) return null;
  const deadline = Math.min(now.getTime() + WAITLIST_OFFER_TTL_MS, ...times.map(value => value - (paid ? 120_000 : 0)));
  return deadline > now.getTime() ? new Date(deadline) : null;
}

export function guestWaitlistState(row: WaitlistViewRow | null, now = new Date()): GuestWaitlistState | null {
  if (!row || !Number.isFinite(row.joinedAt?.getTime())) return null;
  const status = row.status === "notified" ? "waiting" : row.status;
  if (!["waiting", "offered", "accepted", "expired", "withdrawn"].includes(status)) return null;
  const base = { status: status as GuestWaitlistState["status"], joinedAt: row.joinedAt.toISOString(), offer: null };
  if (status !== "offered") return base;
  if (!row.offerExpiresAt || row.offerExpiresAt <= now || !Number.isFinite(row.offerExpiresAt.getTime())) return { ...base, status: "expired" };
  if (!/^[a-f0-9]{24}$/i.test(String(row.offerId)) || !/^[a-f0-9]{24}$/i.test(String(row.offerLotId)) || !Number.isSafeInteger(row.offerPriceCents) || (row.offerPriceCents ?? -1) < 0) return null;
  return { ...base, offer: { id: String(row.offerId), lotId: String(row.offerLotId), priceCents: row.offerPriceCents!, expiresAt: row.offerExpiresAt.toISOString() } };
}
