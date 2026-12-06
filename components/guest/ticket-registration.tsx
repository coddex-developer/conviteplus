"use client";
import { useState } from "react";
import Link from "next/link";
import TicketQr from "@/components/guest/ticket-qr";
export default function TicketRegistration({ eventId, lotId }: { eventId: string; lotId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  async function issue() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + "/ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "issue", lotId }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.code === "TICKET_ALREADY_EXISTS" ? "Você já possui um ingresso. Consulte sua carteira." : "Não foi possível emitir. Verifique sua conta, vagas e prazo."); return; }
      setToken(data.token); setMessage("Inscrição confirmada. Apresente o QR Code na entrada.");
    } catch { setMessage("Serviço temporariamente indisponível."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2">{!token && <button type="button" disabled={busy} onClick={() => void issue()} className="min-h-11 rounded-xl border px-4 font-semibold disabled:opacity-50">{busy ? "Confirmando..." : "Emitir ingresso gratuito"}</button>}{token && <TicketQr token={token} />}<p role="status" className="text-sm">{message}</p><Link className="text-sm underline" href="/convidado/ingressos">Abrir carteira de ingressos</Link></div>;
}
