"use client";

import { useEffect, useState } from "react";
import { deadlinePassed, deadlinePollDelay } from "@/lib/deadline-clock";

/** Null means the current deadline has not yet been checked on this browser.
 *  The initial server/client markup agrees; timers and focus events never run in render.
 */
export function useDeadlinePassed(deadline?: string | null): boolean | null {
  const [sample, setSample] = useState<{ deadline: string; passed: boolean } | null>(null);
  useEffect(() => {
    if (!deadline) return;
    let timer: number | undefined;
    const refresh = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      const now = Date.now();
      setSample({ deadline, passed: deadlinePassed(deadline, now) });
      timer = window.setTimeout(refresh, deadlinePollDelay(deadline, now));
    };
    timer = window.setTimeout(refresh, 0);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [deadline]);
  if (!deadline) return false;
  return sample?.deadline === deadline ? sample.passed : null;
}
