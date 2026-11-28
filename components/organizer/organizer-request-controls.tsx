"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function OrganizerRequestControls({ eventId, requestId }: { eventId: string; requestId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function respond(decision: "approved" | "rejected") {
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/confirmacoes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível analisar o pedido.");
      toast.success(decision === "approved" ? "Pedido aprovado" : "Pedido recusado");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível analisar o pedido.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={pending} onClick={() => void respond("approved")}>Aprovar</Button>
      <Button type="button" variant="outline" disabled={pending} onClick={() => void respond("rejected")}>Recusar</Button>
    </div>
  );
}
