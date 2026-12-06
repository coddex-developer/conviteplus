"use client";

import { useEffect, useRef } from "react";
import { FIREWORK_ASCENT_MS, FIREWORK_BURST_MS, FIREWORK_LAUNCHES, FIREWORKS_DURATION_MS, rocketPoint, sparkPoint } from "@/lib/fireworks-animation";

export function FireworksEffect({ color, scoped, mode = "multi" }: { color: string; scoped: boolean; mode?: "multi" | "gold" | "palette" }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const preview = scoped ? parent.closest(".studio-preview__frame") : null;
    const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : "#ffc857";
    let frame = 0;
    let stopped = false;
    let width = 0, height = 0, ratio = 0;
    const started = performance.now();
    function finish() {
      stopped = true;
      cancelAnimationFrame(frame);
      canvas!.style.visibility = "hidden";
      context!.clearRect(0, 0, width, height);
    }
    function draw(now: number) {
      if (stopped || motion.matches || now - started >= FIREWORKS_DURATION_MS) { finish(); return; }
      const elapsed = now - started;
      const rect = parent!.getBoundingClientRect();
      const clip = preview?.getBoundingClientRect();
      // Paint only the visible portion of the preview rather than a long scrollable invitation.
      const left = Math.max(rect.left, clip?.left ?? 0, 0);
      const top = Math.max(rect.top, clip?.top ?? 0, 0);
      const right = Math.min(rect.right, clip?.right ?? window.innerWidth, window.innerWidth);
      const bottom = Math.min(rect.bottom, clip?.bottom ?? window.innerHeight, window.innerHeight);
      const w = Math.max(0, Math.round(right - left)), h = Math.max(0, Math.round(bottom - top));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_600_000 / Math.max(1, w * h)));
      if (!w || !h) { canvas!.style.visibility = "hidden"; frame = requestAnimationFrame(draw); return; }
      canvas!.style.visibility = "visible";
      canvas!.style.left = (left - rect.left) + "px";
      canvas!.style.top = (top - rect.top) + "px";
      if (w !== width || h !== height || dpr !== ratio) {
        width = w; height = h; ratio = dpr;
        canvas!.width = Math.max(1, Math.round(w * ratio));
        canvas!.height = Math.max(1, Math.round(h * ratio));
        canvas!.style.width = w + "px";
        canvas!.style.height = h + "px";
        context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      const ctx = context!;
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      for (const [index, launch] of FIREWORK_LAUNCHES.entries()) {
        const age = elapsed - launch.start;
        if (age < 0 || age > FIREWORK_ASCENT_MS + FIREWORK_BURST_MS) continue;
        const hue = mode === "gold" ? ["#ffc857","#f9e29c","#eeb74d"][index % 3] : mode === "palette" ? accent : launch.hue;
        if (age < FIREWORK_ASCENT_MS) {
          const t = age / FIREWORK_ASCENT_MS;
          const point = rocketPoint(launch, t, width, height);
          for (let k = 0; k < 9; k++) {
            const a = rocketPoint(launch, t - k * .022, width, height);
            const b = rocketPoint(launch, t - (k + 1) * .022, width, height);
            ctx.globalAlpha = (1 - k / 9) * .85;
            ctx.strokeStyle = hue;
            ctx.lineWidth = Math.max(.7, 3 - k * .25);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
          ctx.globalAlpha = .95;
          ctx.fillStyle = "#fff5d8";
          ctx.beginPath(); ctx.arc(point.x, point.y, 2.7, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        const t = (age - FIREWORK_ASCENT_MS) / FIREWORK_BURST_MS;
        const center = rocketPoint(launch, 1, width, height);
        const radius = Math.min(112, width * .24, height * .23);
        const count = width < 480 ? 26 : 38;
        for (let k = 0; k < count; k++) {
          const angle = (k / count) * Math.PI * 2 + index * .71;
          const speed = radius * (.57 + ((k * 19 + index * 7) % 17) / 30);
          const point = sparkPoint(angle, speed, t);
          const trail = sparkPoint(angle, speed, t - .09);
          const fade = (1 - t) ** 1.45;
          ctx.globalAlpha = fade * .86;
          ctx.strokeStyle = k % 6 === 0 ? "#ffffff" : hue;
          ctx.lineWidth = k % 4 === 0 ? 2.2 : 1.35;
          ctx.beginPath();
          ctx.moveTo(center.x + trail.x, center.y + trail.y);
          ctx.lineTo(center.x + point.x, center.y + point.y);
          ctx.stroke();
          ctx.globalAlpha = fade;
          ctx.fillStyle = k % 3 === 0 ? "#fff5d8" : hue;
          ctx.beginPath(); ctx.arc(center.x + point.x, center.y + point.y, k % 4 === 0 ? 1.9 : 1.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    }
    canvas.style.visibility = "visible";
    frame = requestAnimationFrame(draw);
    motion.addEventListener("change", finish);
    return () => { finish(); motion.removeEventListener("change", finish); };
  }, [color, scoped, mode]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute motion-reduce:hidden" style={{ visibility: "hidden" }} />;
}
