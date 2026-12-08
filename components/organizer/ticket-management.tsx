"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import { SchedulePicker } from "@/components/ui/schedule-picker";

import { useState } from "react";
import TicketScanner from "@/components/organizer/ticket-scanner";
import { localDateTimeValue } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";
import { isTicketTokenFormat } from "@/lib/ticketing/token-format";
const checkInMessages: Record<string, string> = { INVALID_TICKET: "Ingresso inválido ou de outro evento. Entrada negada.", TICKET_ALREADY_USED: "Ingresso já utilizado. Entrada negada.", TICKET_INVALID_OR_USED: "Ingresso inválido ou já utilizado. Entrada negada.", TICKET_CANCELLED: "Ingresso cancelado. Entrada negada.", TICKET_NOT_APPROVED: "Ingresso não aprovado. Entrada negada.", TICKET_CODE_EXPIRED: "QR Code expirado. Solicite um novo na carteira.", ENTRY_DEADLINE_PASSED: "Prazo de entrada encerrado. Entrada negada.", FORBIDDEN: "Sem permissão para validar entradas.", EVENT_UNAVAILABLE: "Evento indisponível para check-in.", RATE_LIMITED: "Limite de leituras atingido. Aguarde um minuto.", CHECK_IN_ERROR: "Validação indisponível. Não autorize a entrada." };

export default function TicketManagement({ eventId, eventName, freeEnabled = false }: { eventId: string; eventName: string; freeEnabled?: boolean }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const [maxPerBuyer,setMaxPerBuyer]=useState("10");
  const [capacity, setCapacity] = useState("100");
  const [deadline, setDeadline] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkResult, setCheckResult] = useState<"approved" | "denied" | null>(null);
  const [stats, setStats] = useState<{ allocated: number; capacity: number; used: number } | null>(null);
  const base = "/api/organizador/eventos/" + encodeURIComponent(eventId);
  async function run(action: "save" | "refresh" | "check" | "enable") {
    setBusy(true); setMessage(""); setCheckResult(null);
    if (action === "check" && !isTicketTokenFormat(token)) { setCheckResult("denied"); setMessage(checkInMessages.INVALID_TICKET); setBusy(false); setToken(""); return; }
    try {
      const response = await fetch(base + (action === "check" ? "/ticket-check-in" : "/tickets"), {
        method: action === "save" ? "PUT" : action === "check" || action === "enable" ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        ...(action === "save" ? { body: JSON.stringify({ capacity: Number(capacity),maxPerBuyer:Number(maxPerBuyer), registrationClosesAt: parseEventDateTime(deadline.slice(0, 10), deadline.slice(11, 16))?.toISOString() }) } : action === "check" ? { body: JSON.stringify({ token: token.trim() }) } : action === "enable" ? { body: JSON.stringify({ action: "enable" }) } : {}),
        cache: "no-store",
      });
      if (!response.ok) { const error = await response.json().catch(() => ({})); throw new Error(action === "check" ? checkInMessages[error.code] ?? "Validação indisponível. Não autorize a entrada." : "Operação indisponível ou dados inválidos."); }
      const data = await response.json();
      if(action==="refresh"&&data.config){setMaxPerBuyer(String(data.config.maxPerBuyer??10));setCapacity(String(data.config.capacity));setDeadline(localDateTimeValue(data.config.registrationClosesAt));}
      if (action === "refresh" && data.config) setStats({ allocated: data.config.allocated, capacity: data.config.capacity, used: data.used });
      if (action === "check") {
        if (data.code !== "CHECK_IN_APPROVED" || typeof data.checkedInAt !== "string" || !Number.isFinite(Date.parse(data.checkedInAt))) throw new Error("Confirmação inválida. Não autorize a entrada.");
        setCheckResult("approved"); setToken("");
      }
      setMessage(action === "save" ? "Configuração salva." : action === "check" ? "Entrada autorizada às " + new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(data.checkedInAt)) : action === "enable" ? "Inscrições habilitadas." : "Consulta concluída.");
    } catch (error) { if (action === "check") { setCheckResult("denied"); setToken(""); } setMessage(error instanceof Error ? error.message : "Não foi possível concluir. Não autorize a entrada."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border p-4">
    <h2 className="text-xl font-semibold">Ingressos experimentais</h2>
    <p>Configure capacidade e lotes; a ativação exige evento publicado e sem convidados tradicionais.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("save"); }}>
      <label className="block">Capacidade<ControlInput className="block w-full rounded-lg border p-2" type="number" min="1" max="100000" required value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
      <label className="block">Limite por comprador<ControlInput className="block w-full rounded-lg border p-2" type="number" min={1} max={10} required value={maxPerBuyer} onChange={e=>setMaxPerBuyer(e.target.value)}/></label><div className="space-y-1"><label htmlFor="manage-ticket-deadline">Encerramento das inscrições (horário de Brasília)</label><SchedulePicker id="manage-ticket-deadline" label="Encerramento das inscrições" required withTime disabled={busy} value={deadline} onChange={setDeadline}/></div>
      <ControlButton className="rounded-lg border px-4 py-2" disabled={busy}>Salvar configuração</ControlButton>
    </form>
    <ControlButton className="rounded-lg border px-4 py-2" disabled={busy} onClick={() => void run("refresh")}>Consultar ocupação</ControlButton>
    {freeEnabled && <div className="space-y-2 rounded-xl border p-3"><a className="block underline" href={`/ingressos/${encodeURIComponent(eventId)}`}>Página de inscrições</a><ControlButton type="button" disabled={busy} className="rounded-lg border px-3 py-2" onClick={async () => { if (await confirmAction("Habilitar inscrições por ingressos e substituir a lista tradicional deste evento? Lotes pagos só estarão disponíveis no sandbox.",{title:"Habilitar ingressos?",confirmLabel:"Habilitar",destructive:false})) void run("enable"); }}>Habilitar ingressos</ControlButton></div>}
    {stats && <p>Ocupação: {stats.allocated}/{stats.capacity} · Entradas: {stats.used}</p>}
    <h3 className="font-semibold">Portaria · {eventName}</h3>
    <p className="text-sm">Somente QR Codes ConvitePlus. O acesso só é autorizado após confirmação do servidor.</p>
    <TicketScanner onScan={value => { setToken(value); setCheckResult(null); setMessage(""); }} />
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("check"); }}>
      <label className="block">Código do ingresso<ControlInput className="block w-full rounded-lg border p-2" required autoComplete="off" maxLength={43} value={token} onChange={e => { setToken(e.target.value); setCheckResult(null); setMessage(""); }} /></label>
      <ControlButton className="rounded-lg border px-4 py-2" disabled={busy}>Validar entrada</ControlButton>
    </form>
    <p role="status" className={checkResult === "approved" ? "font-bold text-app-success-ink" : checkResult === "denied" ? "font-bold text-app-danger-ink" : ""}>{message}</p>
    {confirmationDialog}
  </section>;
}
