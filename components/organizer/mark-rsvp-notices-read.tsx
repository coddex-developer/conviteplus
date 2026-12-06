"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function MarkRsvpNoticesRead({ ids, kind }: { ids: string[]; kind?: "billing" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!ids.length) return null;
  return <Button disabled={busy} type="button" variant="outline" size="sm" onClick={async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/organizador/notificacoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, kind }),
      });
      if (!response.ok) throw new Error("Não foi possível marcar as notificações.");
      router.refresh();
      window.dispatchEvent(new Event("conviteplus:rsvp-notices-read"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar os avisos.");
    } finally {
      setBusy(false);
    }
  }}>{busy ? "Atualizando…" : "Marcar avisos exibidos como lidos"}</Button>;
}
