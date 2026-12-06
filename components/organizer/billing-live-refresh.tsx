"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function BillingLiveRefresh({ initialVersion }: { initialVersion: string }) {
  const router = useRouter();
  const version = useRef(initialVersion);

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    let queued = false;
    let stopped = false;

    async function refresh() {
      if (stopped || document.visibilityState === "hidden") return;
      if (running) { queued = true; return; }
      running = true;
      try {
        const response = await fetch("/api/organizador/saldo", {
          cache: "no-store", signal: controller.signal,
        });
        if (response.status === 401) { stopped = true; return; }
        if (!response.ok) return;
        const data = await response.json() as { version?: string };
        if (controller.signal.aborted || !data.version || data.version === version.current) return;
        version.current = data.version;
        window.dispatchEvent(new Event("conviteplus:billing-changed"));
        // Next refreshes server components without reloading the browser or
        // discarding mounted client state (including the credit odometers).
        router.refresh();
      } catch {
        // A temporary network error must not reset the confirmed balance.
      } finally {
        running = false;
        if (queued && !controller.signal.aborted) { queued = false; void refresh(); }
      }
    }

    void refresh();
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("conviteplus:billing-check", refresh);
    return () => {
      stopped = true;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("conviteplus:billing-check", refresh);
    };
  }, [router]);

  return null;
}
