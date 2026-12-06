"use client";
import { useState } from "react";
import TicketScanner from "@/components/organizer/ticket-scanner";

export default function TicketManagement({ eventId }: { eventId: string }) {
  const [capacity, setCapacity] = useState("100");
  const [deadline, setDeadline] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<{ allocated: number; capacity: number; used: number } | null>(null);
  const base = "/api/organizador/eventos/" + encodeURIComponent(eventId);
  async function run(action: "save" | "refresh" | "check") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(base + (action === "check" ? "/ticket-check-in" : "/tickets"), {
        method: action === "save" ? "PUT" : action === "check" ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        ...(action === "save" ? { body: JSON.stringify({ capacity: Number(capacity), registrationClosesAt: new Date(deadline).toISOString() }) } : action === "check" ? { body: JSON.stringify({ token: token.trim() }) } : {}),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Operação indisponível ou dados inválidos.");
      const data = await response.json();
      if (action === "refresh" && data.config) setStats({ allocated: data.config.allocated, capacity: data.config.capacity, used: data.used });
      if (action === "check") setToken("");
      setMessage(action === "save" ? "Configuração salva. Emissão ainda desativada." : action === "check" ? "Entrada validada." : "Consulta concluída.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border p-4">
    <h2 className="text-xl font-semibold">Ingressos experimentais</h2>
    <p>A emissão permanece desativada até a validação do módulo.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("save"); }}>
      <label className="block">Capacidade<input className="block w-full rounded-lg border p-2" type="number" min="1" max="100000" required value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
      <label className="block">Encerramento das inscrições<input className="block w-full rounded-lg border p-2" type="datetime-local" required value={deadline} onChange={e => setDeadline(e.target.value)} /></label>
      <button className="rounded-lg border px-4 py-2" disabled={busy}>Salvar configuração</button>
    </form>
    <button className="rounded-lg border px-4 py-2" disabled={busy} onClick={() => void run("refresh")}>Consultar ocupação</button>
    {stats && <p>Ocupação: {stats.allocated}/{stats.capacity} · Entradas: {stats.used}</p>}
    <TicketScanner onScan={setToken} />
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("check"); }}>
      <label className="block">Código do ingresso<input className="block w-full rounded-lg border p-2" required autoComplete="off" value={token} onChange={e => setToken(e.target.value)} /></label>
      <button className="rounded-lg border px-4 py-2" disabled={busy}>Validar entrada</button>
    </form>
    <p role="status">{message}</p>
  </section>;
}
