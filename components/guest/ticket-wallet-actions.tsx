"use client";
import { ControlButton } from "@/components/ui/controls";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TicketQr from "@/components/guest/ticket-qr";

export default function TicketWalletActions({ eventId,ticketId, paid = false }: { eventId: string;ticketId:string; paid?: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [seconds,setSeconds]=useState(0);
  const [busy, setBusy] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const run = useCallback(async (action: "recover" | "cancel") => {
    setBusy(true); setMessage(""); setToken("");
    try {
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + "/ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action,ticketId }), cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível concluir. Verifique a disponibilidade do ingresso.");
      const data = await response.json();
      if (action === "recover" && typeof data.token === "string") {
        const expires = Date.parse(data.tokenExpiresAt);
        if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error("Código indisponível. Tente novamente.");
        setExpiresAt(expires); setSeconds(Math.max(0,Math.ceil((expires-Date.now())/1000))); setToken(data.token); setMessage("Código válido por até 5 minutos. O código anterior deixou de valer.");
      } else if (action === "cancel") {
        setMessage("Ingresso cancelado."); router.refresh();
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Operação indisponível."); }
    finally { setBusy(false); setCancelConfirm(false); }
  }, [eventId, ticketId, router]);
  useEffect(()=>{if(!token||!expiresAt||busy||cancelConfirm)return;let requested=false;const tick=()=>{const left=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));setSeconds(left);if(!left&&!document.hidden&&!requested){requested=true;void run("recover");}};tick();const timer=window.setInterval(tick,1000);document.addEventListener("visibilitychange",tick);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);};},[token,expiresAt,busy,cancelConfirm,run]);
  const button = "min-h-11 rounded-xl border border-app-line px-3 py-2 text-sm font-semibold disabled:opacity-50";
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <ControlButton type="button" disabled={busy} onClick={() => token ? setToken("") : void run("recover")} className={button}>{token ? "Ocultar código" : "Gerar código de entrada"}</ControlButton>
      {!paid && <ControlButton type="button" disabled={busy} onClick={() => setCancelConfirm(true)} className={button + " text-app-danger-ink"}>Cancelar ingresso</ControlButton>}{paid && <p className="text-xs text-app-ink-muted">Ingressos pagos exigem conciliação de estorno pelo organizador.</p>}
    </div>
    {token && seconds>0 && <div className="rounded-xl border border-app-line bg-app-surface-muted p-3"><p className="text-xs">Apresente este código ao responsável pela entrada. Válido até {new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(expiresAt))}. Não compartilhe capturas.</p><p className="text-center font-semibold tabular-nums">Renova em {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</p><TicketQr token={token} /><code className="block break-all select-all text-sm">{token}</code></div>}
    {cancelConfirm && <div role="group" aria-label="Confirmar cancelamento" className="space-y-2 rounded-xl border border-app-line p-3"><p className="text-sm">Cancelar invalida o ingresso e libera sua vaga. Deseja continuar?</p><div className="flex gap-2"><ControlButton type="button" disabled={busy} className={button} onClick={() => setCancelConfirm(false)}>Manter ingresso</ControlButton><ControlButton type="button" disabled={busy} className={button + " text-app-danger-ink"} onClick={() => void run("cancel")}>Confirmar cancelamento</ControlButton></div></div>}
    <p role="status" className="text-sm text-app-ink-muted">{message}</p>
  </div>;
}
