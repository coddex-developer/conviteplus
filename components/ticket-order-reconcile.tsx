"use client";
import { ControlButton } from "@/components/ui/controls";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
export default function TicketOrderReconcile({ orderId, role }: { orderId: string; role: "guest" | "organizer" | "admin" }) {
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function check() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/ticket-marketplace/orders/" + encodeURIComponent(orderId) + "/reconcile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok && data.code === "CHECKED" ? "Consulta concluída. Confira o status atualizado." : response.ok && data.code === "NO_PAYMENT" ? "Pagamento ainda não localizado. Se já pagou, não pague novamente." : response.status === 429 ? "Muitas consultas. Aguarde um minuto." : "Consulta indisponível. Não realize outro pagamento se já pagou.");
      if (response.ok) router.refresh();
    } catch { setMessage("Consulta indisponível. Não realize outro pagamento se já pagou."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="space-y-1"><ControlButton type="button" disabled={busy} onClick={() => void check()} className="min-h-11 rounded-lg border border-app-line px-3 text-sm font-semibold disabled:opacity-50">{busy ? "Consultando..." : "Consultar Mercado Pago"}</ControlButton><p className="text-xs text-app-ink-muted" role="status">{message}</p></div>;
}
