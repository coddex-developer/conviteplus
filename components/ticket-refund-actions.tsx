"use client";
import { ControlButton, ControlTextarea } from "@/components/ui/controls";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useOrganizerFinancialRequest } from "@/components/organizer/use-financial-mfa";
export default function TicketRefundActions({ orderId, role }: { orderId: string; role: "guest" | "organizer" }) {
  const router = useRouter(), lock = useRef(false);
  const mfa = useOrganizerFinancialRequest();
  const [open,setOpen] = useState(false), [busy,setBusy] = useState(false), [reason,setReason] = useState(""), [message,setMessage] = useState("");
  async function send() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const body = JSON.stringify(role === "guest" ? { action: "request", reason } : { action: "approve", confirmed: true });
      const sendRequest = () => fetch("/api/ticket-marketplace/orders/" + encodeURIComponent(orderId) + "/refund", { method: "POST", headers: { "Content-Type": "application/json" }, body, cache: "no-store" });
      const response = await (role === "organizer" ? mfa.request(sendRequest) : sendRequest());
      if (!response) return;
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok ? data.code === "REQUESTED" ? "Solicitação registrada. Ainda não houve devolução." : data.code === "CONFIRMED" ? "Devolução confirmada pelo provedor." : "Devolução em conciliação. Não repita a operação." : "Não foi possível concluir. Consulte o pedido antes de repetir.");
      if (response.ok) { setOpen(false); router.refresh(); }
    } catch { setMessage("Resultado incerto. Consulte o pedido antes de repetir."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="space-y-2"><ControlButton type="button" disabled={busy} className="min-h-11 rounded-lg border px-3 text-sm" onClick={()=>setOpen(!open)}>{role === "guest" ? "Solicitar reembolso de teste" : "Autorizar reembolso integral de teste"}</ControlButton>{open && <div className="space-y-2 rounded-xl border p-3">{role === "guest" ? <label>Motivo<ControlTextarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={3} className="block w-full rounded-lg border p-2" /></label> : <p>Confirme a devolução integral deste pagamento simulado. A portaria será bloqueada enquanto o provedor confirma. Não é permitido alterar o valor.</p>}<ControlButton type="button" disabled={busy || role === "guest" && reason.trim().length < 3} onClick={()=>void send()} className="min-h-11 rounded-lg border px-3 font-semibold">{busy ? "Processando..." : "Confirmar"}</ControlButton><ControlButton type="button" disabled={busy} onClick={()=>setOpen(false)} className="ml-2 underline">Voltar</ControlButton></div>}<p role="status" className="text-xs">{message}</p>{role === "organizer" && mfa.dialog}</div>;
}
