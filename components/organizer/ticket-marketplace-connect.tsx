"use client";
import { ControlButton } from "@/components/ui/controls";
import { useState } from "react";
import { useOrganizerFinancialRequest } from "./use-financial-mfa";
export default function TicketMarketplaceConnect({mode="test"}:{mode?:"test"|"production"}) {
  const mfa = useOrganizerFinancialRequest();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function connect() {
    setBusy(true); setMessage("");
    try {
      const res = await mfa.request(() => fetch("/api/organizador/ticket-marketplace", { method: "POST", cache: "no-store" }));
      if (!res) { setBusy(false); return; }
      if (!res.ok) throw new Error("Conexão indisponível. Confira a configuração do Marketplace.");
      const data = await res.json();
      const url = new URL(data.url);
      if (url.origin !== "https://auth.mercadopago.com") throw new Error("Endereço de autorização inválido.");
      window.location.assign(url.href);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Conexão indisponível."); setBusy(false); }
  }
  return <div className="space-y-2"><ControlButton type="button" onClick={() => void connect()} disabled={busy} className="min-h-11 rounded-xl border border-app-line px-4 font-semibold disabled:opacity-50">Conectar conta Mercado Pago{mode==="test"?" de teste":""}</ControlButton><p role="status" className="text-sm">{message}</p>{mfa.dialog}</div>;
}
