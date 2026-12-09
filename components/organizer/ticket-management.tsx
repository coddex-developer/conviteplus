"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { AppSurface } from "@/components/ui/app-surfaces";
import { SchedulePicker } from "@/components/ui/schedule-picker";
import { localDateTimeValue } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";

type Config = { capacity: number; maxPerBuyer: number; registrationClosesAt: string };

export default function TicketManagement({ eventId, initialConfig }: { eventId: string; initialConfig: Config }) {
  const router = useRouter(), lock = useRef(false);
  const [capacity, setCapacity] = useState(String(initialConfig.capacity));
  const [limit, setLimit] = useState(String(initialConfig.maxPerBuyer));
  const [deadline, setDeadline] = useState(localDateTimeValue(initialConfig.registrationClosesAt));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [failed, setFailed] = useState(false);

  async function save() {
    if (lock.current) return;
    setMessage(""); setFailed(false);
    const closes = parseEventDateTime(deadline.slice(0, 10), deadline.slice(11, 16));
    if (!closes) { setFailed(true); setMessage("Informe uma data e um horário válidos."); return; }
    lock.current = true; setBusy(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}/tickets`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ capacity: Number(capacity), maxPerBuyer: Number(limit), registrationClosesAt: closes.toISOString() }),
      });
      if (!response.ok) throw new Error(response.status === 409 ? "Confira a capacidade e os horários dos lotes antes de salvar." : "Não foi possível salvar as regras de venda.");
      setMessage("Regras de venda salvas."); router.refresh();
    } catch (cause) {
      setFailed(true); setMessage(cause instanceof Error ? cause.message : "Não foi possível salvar as regras de venda.");
    } finally { lock.current = false; setBusy(false); }
  }

  const input = "block min-h-11 w-full rounded-lg border border-app-line bg-app-surface px-3";
  return <AppSurface className="space-y-3 p-4">
    <h3 className="font-semibold">Regras de venda</h3>
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">Capacidade<ControlInput className={input} type="number" min={1} max={100000} required value={capacity} onChange={event => setCapacity(event.target.value)} /></label>
        <label className="space-y-1 text-sm font-medium">Limite por comprador<ControlInput className={input} type="number" min={1} max={10} required value={limit} onChange={event => setLimit(event.target.value)} /></label>
        <div className="space-y-1 sm:col-span-2">
          <label className="text-sm font-medium" htmlFor="manage-ticket-deadline">Encerramento das inscrições (horário de Brasília)</label>
          <SchedulePicker id="manage-ticket-deadline" label="Encerramento das inscrições" required withTime disabled={busy} value={deadline} onChange={setDeadline} />
        </div>
      </fieldset>
      <ControlButton type="submit" className="min-h-11 rounded-lg bg-app-brand px-4 text-sm font-semibold text-app-brand-fg disabled:opacity-50" disabled={busy}>{busy ? "Salvando…" : "Salvar regras"}</ControlButton>
    </form>
    {message && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-app-danger-ink" : "text-sm text-app-ink-muted"}>{message}</p>}
  </AppSurface>;
}
