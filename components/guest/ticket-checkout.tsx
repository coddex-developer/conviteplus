"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import TicketResumeCheckout from "./ticket-resume-checkout";
import { ticketCheckoutUrl, type TicketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";
import { checkoutRequest, readCouponQuote, type CheckoutLine, type CouponQuote } from "@/features/guest/ui/ticket-checkout-state";

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
type Stage = "selection" | "review" | "reserved" | "issued" | "existing" | "changed" | "uncertain";
export default function TicketCheckout({ eventId, lines, multiple, coupons, mode, returnTo, onBusyChange, onConfirmed, waitlistOffer, unavailable = false }: {
  eventId: string; lines: CheckoutLine[]; multiple: boolean; coupons: boolean; mode: TicketMarketplaceMode; returnTo: string; onBusyChange?: (busy: boolean) => void; onConfirmed?: () => void; waitlistOffer?: { id: string; expiresAt: string }; unavailable?: boolean;
}) {
  const [stage, setStage] = useState<Stage>("selection"), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [coupon, setCoupon] = useState(""), [quote, setQuote] = useState<CouponQuote | null>(null);
  const [reserved, setReserved] = useState<{ orderId: string; expiresAt: string } | null>(null);
  const lock = useRef(false), completed = useRef(false), summary = useRef<HTMLDivElement>(null);
  const paid = lines.some(line => line.priceCents > 0), quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + (quote?.prices[line.lotId] ?? line.priceCents) * line.quantity, 0);
  async function submit() {
    if (lock.current || completed.current || unavailable) return;
    if (waitlistOffer && !(Date.parse(waitlistOffer.expiresAt) > Date.now())) { setMessage("O prazo desta vaga terminou. Consulte a lista de espera para saber como continuar."); return; }
    lock.current = true; setBusy(true); onBusyChange?.(true); setMessage("");
    const creating = stage === "review";
    try {
      if (!creating) {
        window.dispatchEvent(new CustomEvent("conviteplus-ticket-selected", { detail: eventId }));
        if (paid && coupons && coupon.trim()) {
          const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + "/ticket-coupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(multiple ? { lotIds: lines.map(line => line.lotId) } : { lotId: lines[0].lotId }), code: coupon }), cache: "no-store", signal: AbortSignal.timeout(12000) });
          const checked = response.ok ? readCouponQuote(await response.json(), lines, multiple) : null;
          if (!checked) { setMessage("Não foi possível aplicar esse cupom. Confira o código ou continue sem ele."); return; }
          setQuote(checked);
        } else setQuote(null);
        setStage("review"); window.requestAnimationFrame(() => summary.current?.focus({ preventScroll: true })); return;
      }
      const request = checkoutRequest(lines, multiple, quote, waitlistOffer?.id);
      if (!request) { setMessage("A seleção não está disponível. Revise os ingressos e as quantidades."); setStage("selection"); return; }
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + request.suffix, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request.body), cache: "no-store", signal: AbortSignal.timeout(20000) });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (data?.code === "PRICE_CHANGED") { setStage("changed"); setMessage("O preço mudou desde a seleção. Atualize os valores e confira o total antes de confirmar."); }
        else if (["TICKET_ALREADY_EXISTS", "ORDER_EXISTS", "ORDER_REVIEW"].includes(data?.code)) { completed.current = true; setStage("existing"); setMessage("Já existe um ingresso ou pedido para esta inscrição. Consulte sua carteira antes de fazer outro pagamento."); }
        else if (["WAITLIST_OFFER_UNAVAILABLE", "WAITLIST_OFFER_EXPIRED", "WAITLIST_OFFER_CHANGED", "WAITLIST_PRIORITY"].includes(data?.code)) { setStage("changed"); setMessage(data.code === "WAITLIST_OFFER_EXPIRED" ? "O prazo para confirmar esta vaga terminou. Atualize a página para consultar a lista de espera." : "A disponibilidade desta vaga mudou. Atualize a página e confira sua posição na lista de espera."); }
        else if (response.status >= 500) throw Error("unconfirmed order");
        else { setStage("selection"); setMessage(response.status === 401 ? "Sua sessão expirou. Entre novamente para continuar." : "Não foi possível reservar esta seleção. Confira as vagas e os pedidos na sua carteira."); }
        return;
      }
      if (request.paid) {
        if (!ticketCheckoutUrl(data?.checkoutUrl, mode) || typeof data?.orderId !== "string" || !/^[a-f0-9]{24}$/i.test(data.orderId) || typeof data.expiresAt !== "string" || !Number.isFinite(Date.parse(data.expiresAt))) throw Error("unconfirmed order");
        setReserved({ orderId: data.orderId, expiresAt: data.expiresAt }); setStage("reserved");
      } else {
        if (typeof data?.id !== "string" || !/^[a-f0-9]{24}$/i.test(data.id)) throw Error("unconfirmed registration");
        setStage("issued");
      }
      completed.current = true; onConfirmed?.(); window.requestAnimationFrame(() => summary.current?.focus({ preventScroll: true }));
    } catch {
      if (creating) { completed.current = true; setStage("uncertain"); setMessage("A conexão foi interrompida durante a confirmação. Consulte sua carteira antes de tentar novamente: o pedido pode ter sido criado."); }
      else setMessage("Não foi possível conferir o cupom agora. Tente novamente em instantes.");
    } finally { lock.current = false; setBusy(false); onBusyChange?.(completed.current); }
  }
  return <div className="space-y-4" aria-busy={busy}>
    <div ref={summary} tabIndex={-1} className="space-y-3 rounded-xl border border-app-line bg-app-surface-muted p-4">
      <h3 className="font-semibold">{stage === "reserved" ? "Pedido criado; falta o pagamento" : stage === "issued" ? "Inscrição confirmada" : stage === "review" ? "Confira sua inscrição" : "Resumo da seleção"}</h3>
      <ul className="space-y-2 text-sm">{lines.map(line => <li key={line.lotId} className="flex items-start justify-between gap-3"><span className="min-w-0 break-words">{line.quantity} × {line.name}</span><span className="shrink-0 tabular-nums">{line.priceCents === 0 ? "Gratuito" : money((quote?.prices[line.lotId] ?? line.priceCents) * line.quantity)}</span></li>)}</ul>
      <p className="flex justify-between gap-3 border-t border-app-line pt-3 font-semibold"><span>Total · {quantity} ingresso(s)</span><span className="tabular-nums">{paid ? money(total) : "Gratuito"}</span></p>
      {quote && <p className="text-xs text-app-success-ink">Cupom {quote.code} aplicado.</p>}
      {stage === "review" && <p className="text-sm leading-6 text-app-ink-muted">{paid ? "Após criar o pedido, continue no Mercado Pago. A entrada será liberada quando o pagamento for confirmado." : "Confirme para emitir o ingresso gratuito. Não haverá etapa de pagamento."}</p>}
      {stage === "reserved" && reserved && <><p className="text-sm text-app-ink-muted">A reserva ainda não é um ingresso válido. Continue com o pedido existente dentro do prazo.</p><TicketResumeCheckout {...reserved} label="Continuar para o pagamento" /></>}
      {stage === "issued" && <p role="status" className="text-sm text-app-success-ink">Seu ingresso gratuito está na carteira. Abra o código quando chegar à entrada.</p>}
    </div>
    {message && <p role="alert" className="text-sm leading-6 text-app-danger-ink">{message}</p>}
    {stage === "selection" && paid && coupons && <label className="block space-y-1.5 text-sm font-medium"><span>Cupom de desconto (opcional)</span><ControlInput value={coupon} maxLength={32} disabled={busy} onChange={event => { setCoupon(event.target.value); setQuote(null); setMessage(""); }} className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3" /></label>}
    {["selection", "review"].includes(stage) && <ControlButton type="button" disabled={busy || unavailable} onClick={() => void submit()} className="min-h-12 w-full rounded-xl bg-app-brand px-4 text-sm font-semibold text-app-brand-fg">{busy ? "Conferindo…" : stage === "review" ? paid ? "Criar pedido e continuar" : "Confirmar inscrição gratuita" : "Conferir inscrição"}</ControlButton>}
    {stage === "review" && <ControlButton type="button" disabled={busy} onClick={() => { setStage("selection"); setQuote(null); }} className="min-h-11 w-full rounded-xl border border-app-line px-3 text-sm font-semibold">Voltar à seleção</ControlButton>}
    {stage === "changed" && <ControlButton type="button" onClick={() => window.location.assign(returnTo)} className="min-h-11 w-full rounded-xl border border-app-line px-4 text-sm font-semibold">Atualizar valores</ControlButton>}
    {message === "Sua sessão expirou. Entre novamente para continuar." && <Link href={"/convidado/entrar?next=" + encodeURIComponent(returnTo)} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Entrar novamente</Link>}
    <Link href="/convidado/ingressos" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">{stage === "issued" ? "Abrir meu ingresso" : "Consultar minha carteira"}</Link>
    {paid && mode === "test" && <p className="text-xs text-app-ink-muted">Compra em ambiente de teste.</p>}
  </div>;
}
