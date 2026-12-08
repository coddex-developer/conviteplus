"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import { useRef, useState } from "react";
import Link from "next/link";
import TicketResumeCheckout from "@/components/guest/ticket-resume-checkout";
import {ticketCheckoutUrl,type TicketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";

export default function TicketRegistration({ eventId, lotId, paid = false, priceCents = 0,maxQuantity=1,coupons=false,mode="test",selectedQuantity,onBusyChange }: { eventId: string; lotId: string; paid?: boolean; priceCents?: number;maxQuantity?:number;coupons?:boolean;mode?:TicketMarketplaceMode;selectedQuantity?:number;onBusyChange?:(busy:boolean)=>void }) {
  const [busy, setBusy] = useState(false);
  const [quantity,setQuantity]=useState(selectedQuantity??1);
  const inFlight = useRef(false);
 const [reserved,setReserved]=useState<{orderId:string;expiresAt:string}|null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [issued, setIssued] = useState(false);
  const [coupon,setCoupon]=useState("");const [quote,setQuote]=useState<{code:string;unitPriceCents:number}|null>(null);
  async function issue() {
    if (inFlight.current) return;
    if(!confirmed)window.dispatchEvent(new CustomEvent("conviteplus-ticket-selected",{detail:eventId}));
    if(paid&&!confirmed){
      if(coupons&&coupon.trim()){
        inFlight.current=true;setBusy(true);onBusyChange?.(true);setMessage("");try{const r=await fetch("/api/guest/events/"+encodeURIComponent(eventId)+"/ticket-coupon",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lotId,code:coupon}),cache:"no-store"});const d=await r.json();if(!r.ok||typeof d.code!=="string"||!Number.isSafeInteger(d.unitPriceCents)||d.unitPriceCents<=0||d.unitPriceCents>priceCents)throw Error();setQuote(d);}catch{setMessage("Cupom inválido ou indisponível.");return;}finally{inFlight.current=false;setBusy(false);onBusyChange?.(false);}
      }else setQuote(null);
      setConfirmed(true);return;
    }
    inFlight.current = true; setBusy(true);onBusyChange?.(true); setMessage("");
    try {
      const response = await fetch("/api/guest/events/" + encodeURIComponent(eventId) + (paid ? "/ticket-order" : "/ticket"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(paid ? { lotId, expectedPriceCents:quote?.unitPriceCents??priceCents,quantity,...(quote?{coupon:quote.code}:{}) } : { action: "issue", lotId }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.code === "PRICE_CHANGED" ? "O preço mudou. Atualize a página antes de comprar." : ["TICKET_ALREADY_EXISTS", "ORDER_EXISTS", "ORDER_REVIEW"].includes(data.code) ? "Já existe um ingresso ou pedido. Consulte sua carteira; não realize outro pagamento." : "Não foi possível concluir. Confira sua carteira antes de tentar novamente."); return; }
      if (paid) {
        const url=ticketCheckoutUrl(data.checkoutUrl,mode);if(!url||typeof data.orderId!=="string"||!/^[a-f0-9]{24}$/i.test(data.orderId)||typeof data.expiresAt!=="string"||!Number.isFinite(Date.parse(data.expiresAt)))throw Error("Invalid checkout");setReserved({orderId:data.orderId,expiresAt:data.expiresAt});return;
      }
      setIssued(true); setMessage("Inscrição confirmada. Gere seu QR Code na carteira quando chegar à entrada.");
    } catch { setMessage("Serviço temporariamente indisponível."); }
    finally { inFlight.current = false; setBusy(false);onBusyChange?.(false); setConfirmed(false); }
  }
 if(reserved)return <div className="space-y-3 rounded-xl border p-3"><p className="font-semibold">Pedido reservado</p><p className="text-sm">O prazo abaixo vem do servidor. A reserva não garante aprovação do pagamento.</p><TicketResumeCheckout {...reserved}/><Link href="/convidado/ingressos" className="text-sm underline">Ver pedido na carteira</Link></div>;
  return <div className="space-y-2">{paid&&coupons&&!confirmed&&<label>Cupom (opcional)<ControlInput disabled={busy} value={coupon} maxLength={32} onChange={e=>{setCoupon(e.target.value);setQuote(null);}} className="ml-2 rounded-lg border p-2"/></label>}{paid&&maxQuantity>1&&selectedQuantity===undefined&&<label>Quantidade<ControlSelect disabled={busy||confirmed} value={quantity} onChange={e=>setQuantity(Number(e.target.value))} className="ml-2 rounded-lg border p-2">{Array.from({length:maxQuantity},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</ControlSelect></label>}{paid && confirmed && <p role="status" className="text-sm">Confirme o total de {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((quote?.unitPriceCents??priceCents) * quantity / 100)} para {quantity} ingresso(s){mode==="test"?" de teste":""}.{quote&&" Cupom "+quote.code+" aplicado."} O pagamento será feito exclusivamente no Mercado Pago. <ControlButton type="button" disabled={busy} className="underline" onClick={() => setConfirmed(false)}>Cancelar</ControlButton></p>}{!issued && <ControlButton type="button" disabled={busy} onClick={() => void issue()} className="min-h-11 w-full rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg disabled:opacity-50">{busy ? "Confirmando..." : paid ? (confirmed ? "Confirmar e ir ao Mercado Pago" : mode==="test"?"Comprar ingresso (teste)":"Comprar ingresso") : "Emitir ingresso gratuito"}</ControlButton>}<p role="status" className="text-sm">{message}</p><Link className="text-sm underline" href="/convidado/ingressos">Abrir carteira de ingressos</Link></div>;
}
