"use client";
import { useState } from "react";

const errors: Record<string, string> = {
  ACCOUNT_NOT_VERIFIED: "Confirme seu e-mail para continuar.",
  TICKET_ALREADY_EXISTS: "Você já possui um ingresso. Use Recuperar ingresso.",
  REGISTRATION_UNAVAILABLE: "Inscrições indisponíveis ou vagas esgotadas.",
  TICKET_NOT_CANCELLABLE: "Este ingresso não pode ser cancelado.",
  TICKET_UNAVAILABLE: "Não há ingresso ativo para recuperar.",
};
export default function TicketActions({ eventId }: { eventId: string }) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  async function act(action: "issue" | "recover" | "cancel") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + "/ticket", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }), cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 401 ? "Entre na sua conta para continuar." : errors[data.code] ?? "Operação indisponível.");
      setToken(action === "cancel" ? "" : data.token);
      setConfirmCancel(false);
      setMessage(action === "cancel" ? "Ingresso cancelado." : "Ingresso disponível. Apresente o código na entrada.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border p-4">
    <h2 className="text-xl font-semibold">Meu ingresso</h2>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} className="rounded-lg border px-4 py-2" onClick={() => void act("issue")}>Obter ingresso gratuito</button>
      <button type="button" disabled={busy} className="rounded-lg border px-4 py-2" onClick={() => void act("recover")}>Recuperar ingresso</button>
    </div>
    <p className="text-sm">Recuperar o ingresso invalida o código anterior.</p>
    {token && <div className="space-y-2"><p className="break-all font-mono select-all">{token}</p><p className="text-sm">Não compartilhe este código.</p></div>}
    {confirmCancel ? <div className="space-y-2"><p>Cancelar libera sua vaga e invalida seu ingresso.</p><button type="button" disabled={busy} onClick={() => void act("cancel")} className="rounded-lg border px-4 py-2">Confirmar cancelamento</button><button type="button" disabled={busy} onClick={() => setConfirmCancel(false)} className="px-4 py-2">Voltar</button></div> : <button type="button" disabled={busy} onClick={() => setConfirmCancel(true)} className="rounded-lg border px-4 py-2">Cancelar ingresso</button>}
    <p role="status">{message}</p>
  </section>;
}
