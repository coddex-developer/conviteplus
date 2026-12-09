"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { useRef, useState } from "react";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
type Ticket = { id: string; name: string; lot: string; number: number; status: string; checkedInAt: string | null; checkedInBy: string | null };
const labels: Record<string, string> = { issued: "Emitido", reserved: "Pagamento pendente", used: "Entrada já registrada", cancelled: "Cancelado" };

export default function TicketGateLookup({ eventId }: { eventId: string }) {
  const [email, setEmail] = useState(""), [rows, setRows] = useState<Ticket[]>([]), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const lock = useRef(false);
  async function search() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setRows([]); setMessage("");
    try {
      const response = await fetch("/api/organizador/eventos/" + encodeURIComponent(eventId) + "/ticket-gate-lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }), cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (response.status === 401 || response.status === 403) { setMessage("Seu acesso não permite consultar este evento. Verifique a autorização com o organizador."); return; }
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.tickets) || data.tickets.length > 30) throw Error();
      setRows(data.tickets); setMessage(data.tickets.length ? `${data.tickets.length} ingresso(s) encontrado(s). A consulta não libera a entrada.` : "Nenhum ingresso encontrado neste evento para esse e-mail.");
    } catch { setMessage("Não foi possível consultar agora. Confira a conexão e tente novamente."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <details className="mt-4 border-t border-app-line pt-4">
    <summary className="min-h-11 cursor-pointer font-semibold">Buscar ingresso pelo e-mail</summary>
    <p className="text-sm leading-6 text-app-ink-muted">Informe o e-mail exato do titular. Esta consulta ajuda a localizar o ingresso; a entrada continua dependendo do código atual da carteira.</p>
    <form className="mt-4 space-y-3" onSubmit={event => { event.preventDefault(); void search(); }}>
      <label className="block space-y-1.5 text-sm font-medium"><span>E-mail do titular</span><ControlInput type="email" required maxLength={254} autoComplete="off" value={email} onChange={event => { setEmail(event.target.value); setRows([]); setMessage(""); }} disabled={busy} className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface p-3" /></label>
      <ControlButton type="submit" disabled={busy} className="min-h-11 rounded-xl border border-app-line px-4 text-sm font-semibold">{busy ? "Buscando…" : "Buscar ingresso"}</ControlButton>
    </form>
    <p role="status" className="mt-3 text-sm leading-6 text-app-ink-muted">{message}</p>
    <ul className="mt-3 space-y-3">{rows.map(ticket => <li key={ticket.id} className="space-y-2 rounded-xl border border-app-line p-4 text-sm"><h3 className="break-words font-semibold">{ticket.name}</h3><p className="break-words">{ticket.lot} · ingresso nº {ticket.number ?? 1}</p><p className="font-medium">{labels[ticket.status] ?? "Indisponível"}</p>{ticket.checkedInAt && <p>Entrada em {formatDateTimeInTimeZone(ticket.checkedInAt)}{ticket.checkedInBy ? ` por ${ticket.checkedInBy}` : ""}.</p>}</li>)}</ul>
  </details>;
}
