// Timing shared by the confirmation animation and the legacy email-code flow.
export const FIREWORKS_DURATION_MS = 3200;

export const FIREWORK_LAUNCHES = [
  { start: 0, from: .12, to: .26, height: .34, hue: "#ffc857" },
  { start: 160, from: .88, to: .74, height: .27, hue: "#67d9ff" },
  { start: 460, from: .24, to: .48, height: .18, hue: "#ff739c" },
  { start: 790, from: .78, to: .62, height: .43, hue: "#bda1ff" },
  { start: 1080, from: .10, to: .32, height: .25, hue: "#72e6b1" },
  { start: 1400, from: .90, to: .70, height: .16, hue: "#ffe18d" },
] as const;

export const FIREWORK_ASCENT_MS = 640;
export const FIREWORK_BURST_MS = 1120;
export function rocketPoint(launch: typeof FIREWORK_LAUNCHES[number], progress: number, width: number, height: number) {
  const t = Math.max(0, Math.min(1, progress));
  const rise = 1 - (1 - t) ** 2;
  return { x: (launch.from + (launch.to - launch.from) * t) * width, y: (1.04 - (1.04 - launch.height) * rise) * height };
}

export function sparkPoint(angle: number, speed: number, progress: number) {
  const t = Math.max(0, Math.min(1, progress));
  const spread = 1 - (1 - t) ** 2;
  return { x: Math.cos(angle) * speed * spread, y: Math.sin(angle) * speed * spread + 32 * t * t };
}
