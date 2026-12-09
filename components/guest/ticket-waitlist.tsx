"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ControlButton } from "@/components/ui/controls";
import { AppSurface } from "@/components/ui/app-surfaces";
import { remainingSeconds } from "@/lib/ticketing/gate-client";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import type { GuestWaitlistState } from "@/lib/ticketing/waitlist-rules";
import type { TicketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";
import TicketCheckout from "./ticket-checkout";

export default function TicketWaitlist({ eventId, state, lotName, now, coupons = false, mode = "test", purchasingEnabled = true }: {
  eventId: string; state: GuestWaitlistState | null; lotName?: string; now: number; coupons?: boolean; mode?: TicketMarketplaceMode; purchasingEnabled?: boolean;
}) {
  const router = useRouter(), lock = useRef(false), keepButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false), [purchaseBusy, setPurchaseBusy] = useState(false), [confirmLeave, setConfirmLeave] = useState(false), [message, setMessage] = useState("");
  const offer = state?.offer;
  const [accepted, setAccepted] = useState(false);
  const [seconds, setSeconds] = useState(() => offer ? remainingSeconds(Date.parse(offer.expiresAt), now) : 0);
  const joined = state?.status === "waiting" || state?.status === "offered";
  useEffect(() => {
    if (!offer || accepted) return;
    const tick = () => setSeconds(remainingSeconds(Date.parse(offer.expiresAt)));
    tick(); const timer = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, [offer, accepted]);
  useEffect(() => { if (confirmLeave) keepButton.current?.focus(); }, [confirmLeave]);
  async function send() {
    if (lock.current || purchaseBusy) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + "/ticket-waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: joined ? "leave" : "join" }), cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!response.ok) {
        setMessage(response.status === 409 ? "A disponibilidade mudou. Atualize o evento para conferir as vagas e sua inscrição na lista." : response.status === 401 ? "Entre novamente com a conta que recebeu esta vaga para continuar." : "Não foi possível atualizar a lista. Consulte sua inscrição antes de tentar novamente.");
        return;
      }
      setMessage(joined ? "Você saiu da lista. Se havia uma vaga reservada, ela foi liberada." : "Você está na lista. Acompanhe esta página e seu e-mail para consultar uma vaga com prazo de confirmação.");
      setConfirmLeave(false); router.refresh();
    } catch { setMessage("A conexão foi interrompida. Atualize a página para conferir o resultado antes de tentar novamente."); }
    finally { lock.current = false; setBusy(false); }
  }
  const button = "inline-flex min-h-11 items-center justify-center rounded-xl border border-app-line px-4 text-sm font-semibold";
  const expired = !accepted && (state?.status === "expired" || Boolean(offer && seconds <= 0));
  return <AppSurface className="space-y-4 p-4 sm:p-5" aria-labelledby="waitlist-title">
    <h2 id="waitlist-title" className="font-heading text-xl font-semibold">{accepted ? "Vaga aceita" : offer && !expired ? "Uma vaga está reservada para você" : "Lista de espera"}</h2>
    {offer ? <>
      {!accepted && <><p className="text-sm leading-6 text-app-ink-muted">Esta vaga é exclusiva da sua conta até o prazo abaixo. Confira o ingresso e confirme para continuar.</p>
      <div className="rounded-xl border border-app-warning bg-app-warning-soft p-3 text-sm text-app-warning-ink">
        <p>Confirme até <time dateTime={offer.expiresAt}>{formatDateTimeInTimeZone(offer.expiresAt)}</time> (horário de Brasília).</p>
        <p className="mt-1 font-semibold tabular-nums" aria-hidden="true">{expired ? "Prazo encerrado" : `Restam ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</p>
        <p className="sr-only" role="status">{expired ? "O prazo para confirmar a vaga terminou." : "Há uma vaga disponível para confirmação dentro do prazo."}</p>
      </div></>}
      {!purchasingEnabled && <p role="status" className="text-sm text-app-warning-ink">A confirmação está temporariamente indisponível. Consulte a disponibilidade novamente antes do prazo.</p>}
      <TicketCheckout key={offer.id} eventId={eventId} lines={[{ lotId: offer.lotId, name: lotName || "Vaga da lista de espera", quantity: 1, priceCents: offer.priceCents }]} multiple coupons={coupons} mode={mode} returnTo={"/ingressos/" + eventId} waitlistOffer={{ id: offer.id, expiresAt: offer.expiresAt }} unavailable={expired || !purchasingEnabled || busy} onBusyChange={setPurchaseBusy} onConfirmed={() => setAccepted(true)} />
    </> : state?.status === "accepted" ? <><p className="text-sm leading-6 text-app-ink-muted">Esta vaga já foi aceita. Confira o ingresso ou continue o pagamento do pedido existente na sua carteira.</p><Link href="/convidado/ingressos" className={button}>Abrir minha carteira</Link></> : <p className="text-sm leading-6 text-app-ink-muted">{expired ? "O prazo da última vaga terminou e a disponibilidade pode passar à próxima pessoa da lista. Para tentar outra vaga, entre novamente no final da fila." : state?.status === "waiting" ? "Sua inscrição está na fila. Quando chegar a sua vez, uma vaga poderá ficar reservada por até 15 minutos. Acompanhe esta página e seu e-mail." : "Entre na fila para uma futura vaga. O cadastro ainda não é um ingresso; uma oferta terá prazo para ser confirmada."}</p>}
    {expired && <p className="text-sm text-app-ink-muted">Atualize a disponibilidade antes de continuar. Uma confirmação enviada dentro do prazo ainda pode estar sendo concluída.</p>}
    <div className="flex flex-wrap gap-2">
      {state?.status !== "accepted" && !accepted && !confirmLeave && <ControlButton type="button" disabled={busy || purchaseBusy} className={button} onClick={() => joined ? setConfirmLeave(true) : void send()}>{busy ? "Atualizando…" : joined ? offer ? "Recusar vaga e sair da lista" : "Sair da lista de espera" : "Entrar na lista de espera"}</ControlButton>}
      {!accepted && <ControlButton type="button" disabled={busy || purchaseBusy} className={button} onClick={() => router.refresh()}>Atualizar disponibilidade</ControlButton>}
    </div>
    {confirmLeave && <div role="group" aria-label="Confirmar saída da lista" className="space-y-3 rounded-xl border border-app-line p-3"><p className="text-sm">Você perderá sua posição na fila e qualquer vaga reservada será liberada. Deseja sair?</p><div className="flex flex-wrap gap-2"><ControlButton ref={keepButton} type="button" disabled={busy} className={button} onClick={() => setConfirmLeave(false)}>Permanecer na lista</ControlButton><ControlButton type="button" disabled={busy} className={button + " text-app-danger-ink"} onClick={() => void send()}>Confirmar saída</ControlButton></div></div>}
    {message && <p role="status" className="text-sm leading-6">{message}</p>}
  </AppSurface>;
}
