"use client";
import { useState } from "react";
import TicketScanner from "@/components/organizer/ticket-scanner";
import { parseEventDateTime } from "@/lib/timezone";

export default function TicketManagement({ eventId, freeEnabled = false }: { eventId: string; freeEnabled?: boolean }) {
  const [capacity, setCapacity] = useState("100");
  const [deadline, setDeadline] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<{ allocated: number; capacity: number; used: number } | null>(null);
  const base = "/api/organizador/eventos/" + encodeURIComponent(eventId);
  async function run(action: "save" | "refresh" | "check" | "enable") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(base + (action === "check" ? "/ticket-check-in" : "/tickets"), {
        method: action === "save" ? "PUT" : action === "check" || action === "enable" ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        ...(action === "save" ? { body: JSON.stringify({ capacity: Number(capacity), registrationClosesAt: parseEventDateTime(deadline.slice(0, 10), deadline.slice(11, 16))?.toISOString() }) } : action === "check" ? { body: JSON.stringify({ token: token.trim() }) } : action === "enable" ? { body: JSON.stringify({ action: "enable" }) } : {}),
        cache: "no-store",
      });
      if (!response.ok) { const error = await response.json().catch(() => ({})); throw new Error(error.code === "ENTRY_DEADLINE_PASSED" ? "O prazo de entrada deste ingresso encerrou." : "Operação indisponível ou dados inválidos."); }
      const data = await response.json();
      if (action === "refresh" && data.config) setStats({ allocated: data.config.allocated, capacity: data.config.capacity, used: data.used });
      if (action === "check") setToken("");
      setMessage(action === "save" ? "Configuração salva." : action === "check" ? "Entrada validada." : action === "enable" ? "Inscrições habilitadas." : "Consulta concluída.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border p-4">
    <h2 className="text-xl font-semibold">Ingressos experimentais</h2>
    <p>Configure capacidade e lotes; a ativação exige evento publicado e sem convidados tradicionais.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("save"); }}>
      <label className="block">Capacidade<input className="block w-full rounded-lg border p-2" type="number" min="1" max="100000" required value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
      <label className="block">Encerramento das inscrições (horário de Brasília)<input className="block w-full rounded-lg border p-2" type="datetime-local" required value={deadline} onChange={e => setDeadline(e.target.value)} /></label>
      <button className="rounded-lg border px-4 py-2" disabled={busy}>Salvar configuração</button>
    </form>
    <button className="rounded-lg border px-4 py-2" disabled={busy} onClick={() => void run("refresh")}>Consultar ocupação</button>
    {freeEnabled && <div className="space-y-2 rounded-xl border p-3"><a className="block underline" href={`/ingressos/${encodeURIComponent(eventId)}`}>Página de inscrições</a><button type="button" disabled={busy} className="rounded-lg border px-3 py-2" onClick={() => { if (window.confirm("Habilitar inscrições por ingressos e substituir a lista tradicional deste evento? Lotes pagos só estarão disponíveis no sandbox.")) void run("enable"); }}>Habilitar ingressos</button></div>}
    {stats && <p>Ocupação: {stats.allocated}/{stats.capacity} · Entradas: {stats.used}</p>}
    <TicketScanner onScan={setToken} />
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("check"); }}>
      <label className="block">Código do ingresso<input className="block w-full rounded-lg border p-2" required autoComplete="off" value={token} onChange={e => setToken(e.target.value)} /></label>
      <button className="rounded-lg border px-4 py-2" disabled={busy}>Validar entrada</button>
    </form>
    <p role="status">{message}</p>
  </section>;
}
