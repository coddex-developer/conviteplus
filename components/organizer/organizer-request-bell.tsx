"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

export function OrganizerRequestBell() {
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/organizador/notificacoes", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const result = await response.json() as { pending: number };
        setPending(result.pending);
      } catch {
        // A próxima atualização tentará novamente.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  return <Link href="/organizador/notificacoes" aria-label={pending ? `Pedidos de participação, ${pending} pendentes` : "Pedidos de participação"} className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-app-line bg-app-surface text-app-ink focus-visible:ring-2 focus-visible:ring-app-ring">
    <Bell aria-hidden="true" className="size-5" />
    {pending !== null && pending > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-violet-700 px-1.5 text-xs leading-5 font-bold text-white">{pending > 99 ? "99+" : pending}</span>}
  </Link>;
}
