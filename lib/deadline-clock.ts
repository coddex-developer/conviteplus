/** Pure deadline calculation for presentation only. Backend authorization is independent. */
export function deadlinePassed(deadline: string | null | undefined, now: number): boolean {
  if (!deadline || !Number.isFinite(now)) return false;
  const target = Date.parse(deadline);
  return Number.isFinite(target) && target <= now;
}

/** Bound timer intervals, including dates beyond the browser's maximum timeout. */
export function deadlinePollDelay(deadline: string, now: number): number {
  const target = Date.parse(deadline);
  if (!Number.isFinite(target) || !Number.isFinite(now) || target <= now) return 30_000;
  return Math.max(1, Math.min(30_000, Math.ceil(target - now)));
}
