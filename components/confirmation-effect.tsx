import { FireworksEffect } from "@/components/fireworks-effect";
import type { InvitationEffect } from "@/lib/invitation-design";

const symbols: Record<InvitationEffect, string> = {
  none: "",
  confetti: "▪",
  hearts: "♥",
  petals: "❀",
  stars: "✦",
  fireworks: "✺",
  reveal: "?",
};

export function ConfirmationEffect({
  effect,
  color,
  runKey,
  scoped = false,
}: {
  effect: InvitationEffect;
  color: string;
  runKey: string | number;
  scoped?: boolean;
}) {
  if (effect === "fireworks") return <div key={`fireworks-${runKey}`} aria-hidden="true" className={`pointer-events-none inset-0 z-50 overflow-hidden ${scoped ? "absolute invitation-effect--scoped" : "fixed"}`}><FireworksEffect color={color} scoped={scoped} /></div>;
  const symbol = symbols[effect];
  if (!symbol) return null;
  return <div key={`${effect}-${runKey}`} className={`pointer-events-none inset-0 z-50 overflow-hidden ${scoped ? "absolute invitation-effect--scoped" : "fixed"}`}>
    {effect === "reveal" && (
      <p role="status" className="cp-celebration-reveal absolute left-1/2 top-8 -translate-x-1/2 rounded-full bg-white/95 px-5 py-3 text-base font-bold shadow-xl">
        Menino ou menina?
      </p>
    )}
    {Array.from({ length: 22 }, (_, index) => (
      <span
        key={index}
        aria-hidden="true"
        className="cp-celebration-particle absolute top-[-2rem] text-2xl font-bold motion-reduce:hidden"
        style={{
          left: `${8 + (index * 37) % 84}%`,
          color,
          animationDelay: `${(index % 6) * 0.07}s`,
          transform: `translateX(${(index % 5 - 2) * 18}px)`,
        }}
      >
        {symbol}
      </span>
    ))}
  </div>;
}
