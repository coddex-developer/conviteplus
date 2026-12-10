export type Point = { x: number; y: number };

/** Collision between a continuous pointer segment and a moving circular target. */
export function sliceHitsTarget(from: Point, to: Point, target: Point, radius: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx*dx + dy*dy;
  if (lengthSquared < 36 || radius <= 0) return false;
  const t = Math.max(0, Math.min(1, ((target.x-from.x)*dx+(target.y-from.y)*dy)/lengthSquared));
  return Math.hypot(from.x+t*dx-target.x, from.y+t*dy-target.y) <= radius;
}

/** A repeated ballistic arc, entirely in the logical 320×260 playfield. */
export function pumpkinPosition(elapsedMs: number, round: number, reduced = false): Point {
  if (reduced) return {x: [82,160,238][round%3], y: 115};
  const t = Math.max(0, elapsedMs % 1700)/1700;
  const forward = round%2 === 0;
  return {x: forward ? 65+t*190 : 255-t*190, y: 310-840*t*(1-t)};
}
