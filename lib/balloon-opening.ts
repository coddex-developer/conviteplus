export const BALLOON_COUNT = 5;

type Point = { x: number; y: number };
type EllipseBounds = { left: number; top: number; width: number; height: number };

/** Test the full pointer segment in the balloon's local ellipse, including taps. */
export function balloonSegmentHit(from: Point, to: Point, bounds: EllipseBounds): boolean {
  if (bounds.width <= 0 || bounds.height <= 0) return false;
  const rx = bounds.width / 2, ry = bounds.height / 2;
  const cx = bounds.left + rx, cy = bounds.top + ry;
  const x = (from.x-cx)/rx, y = (from.y-cy)/ry;
  const dx = (to.x-from.x)/rx, dy = (to.y-from.y)/ry;
  const length = dx*dx+dy*dy;
  const t = length > 0 ? Math.max(0,Math.min(1,-(x*dx+y*dy)/length)) : 0;
  return (x+t*dx)**2+(y+t*dy)**2 <= 1;
}

/** Returns the original array for duplicate/invalid hits, preventing extra sounds or counts. */
export function recordBalloonPop(popped: readonly number[], id: number): readonly number[] {
  if (!Number.isInteger(id) || id<0 || id>=BALLOON_COUNT || popped.includes(id)) return popped;
  return [...popped,id];
}
