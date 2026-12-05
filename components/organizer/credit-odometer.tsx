"use client";

import { useEffect, useRef } from "react";

const digits = Array.from({ length: 30 }, (_, index) => index % 10);
const format = new Intl.NumberFormat("pt-BR");
const offset = (index: number) => `translateY(-${index}em)`;

/** Visual-only odometer for organizer credit counts. The real value never changes. */
export function CreditOdometer({ value }: { value: number }) {
  const count = Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const formatted = format.format(count);
  const container = useRef<HTMLSpanElement>(null);
  const previous = useRef(0);

  useEffect(() => {
    const from = previous.current;
    previous.current = count;
    if (from === count || !container.current) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reels = Array.from(container.current.querySelectorAll<HTMLElement>("[data-credit-place]"));
    const animations: Animation[] = [];

    for (const reel of reels) {
      reel.getAnimations?.().forEach((animation) => animation.cancel());
      if (motion.matches || typeof reel.animate !== "function") continue;
      const place = Number(reel.dataset.creditPlace);
      const before = Math.floor(from / place);
      const after = Math.floor(count / place);
      if (before === after) continue;
      const end = 10 + (after % 10);
      const difference = after - before;
      const steps = Math.abs(difference) % 10 || 10;
      const start = end - Math.sign(difference) * steps;
      animations.push(reel.animate(
        [{ transform: offset(start) }, { transform: offset(end) }],
        { duration: 1200, easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)" },
      ));
    }

    const stopForReducedMotion = () => {
      if (motion.matches) animations.forEach((animation) => animation.cancel());
    };
    motion.addEventListener?.("change", stopForReducedMotion);
    return () => motion.removeEventListener?.("change", stopForReducedMotion);
  }, [count]);

  let place = 10 ** (String(count).length - 1);
  return (
    <span className="inline-block whitespace-nowrap tabular-nums">
      <span className="sr-only">{formatted}</span>
      <span ref={container} aria-hidden="true">
        {Array.from(formatted).map((character, index) => {
          if (!/^[0-9]$/.test(character)) return <span key={`separator-${index}`}>{character}</span>;
          const digitPlace = place;
          place /= 10;
          return (
            <span
              key={digitPlace}
              className="inline-block overflow-hidden align-[-0.05em]"
              style={{ width: "1ch", height: "1em", lineHeight: 1 }}
            >
              <span
                data-credit-place={digitPlace}
                className="block text-center"
                style={{ transform: offset(10 + Number(character)) }}
              >
                {digits.map((digit, row) => (
                  <span key={row} className="block" style={{ height: "1em", lineHeight: 1 }}>{digit}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
