"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { AppSurface } from "@/components/ui/app-surfaces";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleX, ScanLine, TriangleAlert, Volume2 } from "lucide-react";
import TicketScanner from "./ticket-scanner";
import TicketGateOverview from "./ticket-gate-overview";
import { isTicketTokenFormat } from "@/lib/ticketing/token-format";
import { isApprovedCheckIn, readGateAdmission, type GateAdmissionDetails } from "@/lib/ticketing/gate-client";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

const labels: Record<string, string> = { TICKET_ALREADY_USED: "Este ingresso já foi utilizado", INVALID_TICKET: "Ingresso inválido ou de outro evento", TICKET_INVALID_OR_USED: "O ingresso não está disponível para entrada", TICKET_CODE_EXPIRED: "Código expirado. Peça ao titular para abrir um novo código na carteira", TICKET_CANCELLED: "Ingresso cancelado", TICKET_NOT_APPROVED: "Pagamento ainda não aprovado", ENTRY_DEADLINE_PASSED: "Horário de entrada encerrado", FORBIDDEN: "Seu acesso à portaria foi revogado", EVENT_UNAVAILABLE: "Evento indisponível", RATE_LIMITED: "Muitas consultas. Aguarde um minuto para tentar novamente" };

export default function TicketGate({ eventId }: { eventId: string }) {
  const [token, setToken] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<"idle" | "approved" | "denied" | "uncertain">("idle");
  const [admission, setAdmission] = useState<GateAdmissionDetails | null>(null), [revision, setRevision] = useState(0);
  const [full, setFull] = useState(false), [sound, setSound] = useState(false);
  const lock = useRef(false), halted = useRef(false), root = useRef<HTMLElement>(null), audio = useRef<AudioContext | null>(null), result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === root.current); document.addEventListener("fullscreenchange", change);
    return () => { document.removeEventListener("fullscreenchange", change); void audio.current?.close().catch(() => {}); };
  }, []);
  async function toggleSound() {
    try { audio.current ??= new AudioContext(); if (sound) await audio.current.suspend(); else await audio.current.resume(); setSound(!sound); }
    catch { setSound(false); }
  }
  function signal(approved: boolean) {
    try {
      navigator.vibrate?.(approved ? 100 : [120, 80, 120]);
      const context = audio.current;
      if (context?.state === "running") { const oscillator = context.createOscillator(), gain = context.createGain(); oscillator.frequency.value = approved ? 880 : 220; gain.gain.value = .10; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .16); }
    } catch { /* The text result remains available without device feedback. */ }
  }
  async function check(value: string, source: "scan" | "manual" = "scan") {
    if (lock.current || halted.current || !isTicketTokenFormat(value)) return;
    lock.current = true; setBusy(true); setOutcome("idle"); setAdmission(null); setMessage("Conferindo ingresso. Aguarde para autorizar a entrada.");
    const controller = new AbortController(), timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("/api/organizador/eventos/" + encodeURIComponent(eventId) + "/ticket-check-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: value, source }), cache: "no-store", signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (isApprovedCheckIn(response.ok, data)) {
        setOutcome("approved"); setMessage("Entrada autorizada"); setAdmission(readGateAdmission(data.admission)); setRevision(value => value + 1); signal(true);
      } else if (response.status >= 400 && response.status < 500 && data && typeof data.code === "string" && labels[data.code]) {
        setOutcome("denied"); setMessage(labels[data.code]);
        if (data.code === "TICKET_ALREADY_USED") setAdmission(readGateAdmission(data.admission));
        signal(false);
      } else throw Error("unconfirmed admission");
    } catch {
      halted.current = true; setOutcome("uncertain"); setMessage("Não foi possível confirmar a entrada"); signal(false);
    } finally {
      window.clearTimeout(timer); setToken(""); lock.current = false; setBusy(false);
      if (source === "manual") window.requestAnimationFrame(() => result.current?.focus({ preventScroll: true }));
    }
  }
  async function toggleFull() { try { if (document.fullscreenElement === root.current) await document.exitFullscreen(); else if (root.current?.requestFullscreen) await root.current.requestFullscreen(); } catch { /* Fullscreen is optional. */ } }
  const Icon = outcome === "approved" ? CheckCircle2 : outcome === "denied" ? CircleX : outcome === "uncertain" ? TriangleAlert : ScanLine;
  const tone = outcome === "approved" ? "border-app-success bg-app-success-soft text-app-success-ink" : outcome === "denied" ? "border-app-danger bg-app-danger-soft text-app-danger-ink" : outcome === "uncertain" ? "border-app-warning bg-app-warning-soft text-app-warning-ink" : "border-app-line bg-app-surface-muted text-app-ink";
  return <section ref={root} className="space-y-4 overflow-auto rounded-xl bg-app-canvas p-1" data-ticket-gate>
    <div className="flex flex-wrap justify-end gap-2"><ControlButton type="button" aria-pressed={sound} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-app-line bg-app-surface px-3 text-sm font-semibold" onClick={() => void toggleSound()}><Volume2 aria-hidden="true" className="size-4" />{sound ? "Desativar sons" : "Ativar sons"}</ControlButton><ControlButton type="button" className="min-h-11 rounded-xl border border-app-line bg-app-surface px-3 text-sm font-semibold" onClick={() => void toggleFull()}>{full ? "Sair da tela cheia" : "Tela cheia"}</ControlButton></div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
      <AppSurface className="space-y-5 p-4 sm:p-5" aria-label="Leitura e resultado do ingresso">
        <div ref={result} tabIndex={-1} role="status" aria-live="assertive" aria-atomic="true" className={"space-y-3 rounded-xl border-2 p-5 " + tone}>
          <div className="flex items-start gap-3"><Icon aria-hidden="true" className="size-8 shrink-0" /><p className="font-heading text-xl font-semibold sm:text-2xl">{message || "Aguardando ingresso"}</p></div>
          {outcome === "denied" && <p className="font-semibold">Não autorize uma nova entrada.</p>}
          {outcome === "uncertain" && <p className="text-sm leading-6">Mantenha a entrada bloqueada e confira as últimas entradas. A solicitação pode ter sido registrada antes da interrupção.</p>}
          {admission && <dl className="grid gap-3 border-t border-current/20 pt-3 text-sm sm:grid-cols-2"><div><dt className="font-medium">Titular</dt><dd className="break-words text-base font-semibold">{admission.holderName}</dd></div><div><dt className="font-medium">Lote e ingresso</dt><dd className="break-words">{admission.lotName} · nº {admission.ticketNumber}</dd></div>{admission.checkedInAt && <div><dt className="font-medium">{outcome === "denied" ? "Entrada anterior" : "Entrada registrada em"}</dt><dd>{formatDateTimeInTimeZone(admission.checkedInAt)}</dd></div>}{admission.checkedInBy && <div><dt className="font-medium">Responsável pela entrada</dt><dd className="break-words">{admission.checkedInBy}</dd></div>}</dl>}
        </div>
        <TicketScanner continuous onScan={check} paused={busy || outcome === "uncertain"} />
        {outcome === "uncertain" && <ControlButton type="button" className="min-h-11 rounded-xl border border-app-warning px-4 text-sm font-semibold text-app-warning-ink" onClick={() => { halted.current = false; setOutcome("idle"); setMessage(""); }}>Conferi o histórico; continuar leituras</ControlButton>}
        <details className="border-t border-app-line pt-3"><summary className="min-h-11 cursor-pointer text-sm font-semibold">Digitar o código manualmente</summary><form className="space-y-3 pt-2" onSubmit={event => { event.preventDefault(); void check(token, "manual"); }}><label className="block space-y-1.5 text-sm font-medium"><span>Código de entrada ConvitePlus</span><ControlInput autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={43} value={token} disabled={busy || outcome === "uncertain"} onChange={event => setToken(event.target.value)} className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface p-3" /></label><p className="text-xs text-app-ink-muted">Peça ao titular o código atual da carteira. A digitação passa pela mesma validação da câmera.</p><ControlButton type="submit" disabled={busy || outcome === "uncertain" || !isTicketTokenFormat(token)} className="min-h-11 rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg">{busy ? "Validando…" : "Validar entrada"}</ControlButton></form></details>
      </AppSurface>
      <aside aria-label="Consulta e últimas entradas"><TicketGateOverview eventId={eventId} revision={revision} /></aside>
    </div>
  </section>;
}
