"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {RichTextRenderer} from "@/components/ui/rich-text/rich-text-renderer";
import {useState,useRef} from "react";
import Link from "next/link";
import TicketResumeCheckout from "@/components/guest/ticket-resume-checkout";
import {ticketCheckoutUrl,type TicketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import TicketRegistration from "@/components/guest/ticket-registration";
type Choice={id:string;name:string;description?:string;descriptionRich?:unknown;priceCents:number;available:number;maxQuantity:number;entryClosesAt:string|null};
type Line={lotId:string;quantity:number;priceCents:number};
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
const date=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
function Checkout({eventId,lines,coupons,mode,onBusyChange}:{eventId:string;lines:Line[];coupons:boolean;mode:TicketMarketplaceMode;onBusyChange:(busy:boolean)=>void}){
 const [busy,setBusy]=useState(false),[coupon,setCoupon]=useState(""),[message,setMessage]=useState(""),[confirmed,setConfirmed]=useState(false);
 const [quote,setQuote]=useState<{code:string;prices:Record<string,number>}|null>(null);
 const lock=useRef(false);
 const [reserved,setReserved]=useState<{orderId:string;expiresAt:string}|null>(null);
 const total=lines.reduce((s,l)=>s+(quote?.prices[l.lotId]??l.priceCents)*l.quantity,0);
 async function submit(){
  if(lock.current)return;lock.current=true;setBusy(true);onBusyChange(true);setMessage("");
  try{
   if(!confirmed){
    window.dispatchEvent(new CustomEvent("conviteplus-ticket-selected",{detail:eventId}));
    if(coupons&&coupon.trim()){
     const r=await fetch("/api/guest/events/"+encodeURIComponent(eventId)+"/ticket-coupon",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lotIds:lines.map(l=>l.lotId),code:coupon}),cache:"no-store"});
     const d=await r.json();if(!r.ok||typeof d.code!=="string"||!Array.isArray(d.lines)||d.lines.length!==lines.length){setMessage("Cupom inválido ou indisponível.");return;}
     const prices:Record<string,number>={};
     for(const line of lines){const p=d.lines.find((q:{lotId:string})=>q.lotId===line.lotId)?.unitPriceCents;if(!Number.isSafeInteger(p)||p<0||p>line.priceCents||(line.priceCents>0&&p===0)){setMessage("Não foi possível conferir o desconto.");return;}prices[line.lotId]=p;}
     setQuote({code:d.code,prices});
    }else setQuote(null);
    setConfirmed(true);return;
   }
   const r=await fetch("/api/guest/events/"+encodeURIComponent(eventId)+"/ticket-order",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lines:lines.map(l=>({lotId:l.lotId,quantity:l.quantity,expectedPriceCents:quote?.prices[l.lotId]??l.priceCents})),...(quote?{coupon:quote.code}:{})}),cache:"no-store"});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){setMessage(d.code==="PRICE_CHANGED"?"Os preços mudaram. Atualize a página.":["ORDER_EXISTS","ORDER_REVIEW"].includes(d.code)?"Existe um pedido pendente. Consulte sua carteira antes de pagar novamente.":"Não foi possível reservar todos os ingressos. Confira a disponibilidade e a carteira.");setConfirmed(false);return;}
   const url=ticketCheckoutUrl(d.checkoutUrl,mode);if(!url||typeof d.orderId!=="string"||!/^[a-f0-9]{24}$/i.test(d.orderId)||typeof d.expiresAt!=="string"||!Number.isFinite(Date.parse(d.expiresAt)))throw Error("Invalid checkout");setReserved({orderId:d.orderId,expiresAt:d.expiresAt});return;
  }catch{setMessage("Serviço indisponível. Confira sua carteira antes de tentar novamente.");setConfirmed(false);}
  finally{lock.current=false;setBusy(false);onBusyChange(false);}
 }
 if(reserved)return <div className="space-y-3 rounded-xl border p-3"><p className="font-semibold">Pedido reservado</p><p className="text-sm">O prazo abaixo vem do servidor. A reserva não garante aprovação do pagamento.</p><TicketResumeCheckout {...reserved}/><Link href="/convidado/ingressos" className="text-sm underline">Ver pedido na carteira</Link></div>;
 return <div className="space-y-3">{coupons&&!confirmed&&<label className="block text-sm">Cupom (opcional)<ControlInput className="mt-1 w-full rounded-lg border border-app-line p-2" value={coupon} maxLength={32} disabled={busy} onChange={e=>{setCoupon(e.target.value);setQuote(null);}}/></label>}{confirmed&&<p role="status" className="text-sm">Confirme {lines.reduce((s,l)=>s+l.quantity,0)} ingresso(s) por {money(total)}{quote?" com o cupom "+quote.code:""}. Você será redirecionado ao Mercado Pago. <ControlButton type="button" disabled={busy} className="underline" onClick={()=>{setConfirmed(false);setQuote(null);}}>Cancelar</ControlButton></p>}<ControlButton type="button" disabled={busy} onClick={()=>void submit()} className="min-h-11 w-full rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg disabled:opacity-50">{busy?"Processando…":confirmed?"Confirmar e pagar":mode==="test"?"Comprar ingressos (teste)":"Comprar ingressos"}</ControlButton><p role="status" className="text-sm">{message}</p><Link className="text-sm underline" href="/convidado/ingressos">Abrir carteira de ingressos</Link></div>;
}
export default function TicketPurchasePanel({eventId,lots,authenticated,coupons,open,mode="test",initialLot,initialQuantity,multi=false,remaining=10,buyerLimit=10,initialCart,preview=false}:{eventId:string;lots:Choice[];authenticated:boolean;coupons:boolean;open:boolean;mode?:TicketMarketplaceMode;initialLot?:string;initialQuantity?:number;multi?:boolean;remaining?:number;buyerLimit?:number;initialCart?:string;preview?:boolean}){
 const limit=Math.min(10,remaining);
 const [selection,setSelection]=useState<Record<string,number>>(()=>{const result:Record<string,number>={};const entries=multi&&initialCart&&initialCart.length<=300?initialCart.split(",").map(v=>v.split(":")):[[initialLot??"",String(initialQuantity??1)]];let left=limit,free=0;for(const [id,raw] of entries){const lot=lots.find(l=>l.id===id);if(!lot||!/^\d{1,2}$/.test(raw??"")||result[id]||(!multi&&Object.keys(result).length))continue;const qty=Math.min(Number(raw),lot.maxQuantity,left,lot.priceCents===0?1-free:10);if(qty>0){result[id]=qty;left-=qty;if(lot.priceCents===0)free+=qty;}}return result;});
 const [busy,setBusy]=useState(false);
 const lines=lots.filter(l=>selection[l.id]>0&&l.maxQuantity>0).map(l=>({lotId:l.id,quantity:Math.min(selection[l.id],l.maxQuantity),priceCents:l.priceCents}));
 const quantity=lines.reduce((s,l)=>s+l.quantity,0),free=lines.reduce((s,l)=>s+(l.priceCents===0?l.quantity:0),0),total=lines.reduce((s,l)=>s+l.quantity*l.priceCents,0);
 function change(lot:Choice,delta:number){setSelection(previous=>{const next=multi?{...previous}:previous[lot.id]?{[lot.id]:previous[lot.id]}:{};const count=Object.values(next).reduce((s,v)=>s+v,0);const freebies=lots.reduce((s,l)=>s+(l.priceCents===0?(next[l.id]??0):0),0);if(delta>0&&(count>=limit||lot.priceCents===0&&freebies>=1))return previous;const qty=Math.max(0,Math.min(lot.maxQuantity,(next[lot.id]??0)+delta));if(qty)next[lot.id]=qty;else delete next[lot.id];return next;});}
 const key=lines.map(l=>l.lotId+":"+l.quantity).join(",");
 return <section className="space-y-4 rounded-2xl border border-app-line bg-app-surface p-4 shadow-sm sm:p-5" id="comprar-ingressos"><h2 className="font-heading text-xl font-bold">Ingressos</h2>
 {!open?<p>Inscrições encerradas.</p>:!lots.length?<p>Nenhum ingresso disponível neste momento.</p>:<>
 {lots.map(lot=>{const selected=lines.find(l=>l.lotId===lot.id)?.quantity??0;return <article key={lot.id} className="rounded-xl border border-app-line p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{lot.name}</h3><p className="mt-1 font-semibold">{lot.priceCents?money(lot.priceCents):"Gratuito"}</p><p className="text-xs text-app-ink-muted">{lot.available>0?lot.available+" vagas disponíveis":"Esgotado"}</p></div><div className="flex shrink-0 items-center gap-2"><ControlButton type="button" aria-label={"Remover "+lot.name} disabled={preview||busy||!selected} onClick={()=>change(lot,-1)} className="size-10 rounded-lg border border-app-line disabled:opacity-40">−</ControlButton><span className="w-4 text-center tabular-nums">{selected}</span><ControlButton type="button" aria-label={"Adicionar "+lot.name} disabled={preview||busy||selected>=lot.maxQuantity||(multi&&quantity>=limit)||(multi&&lot.priceCents===0&&free>=1)} onClick={()=>change(lot,1)} className="size-10 rounded-lg border border-app-line disabled:opacity-40">+</ControlButton></div></div>{Boolean(lot.description||lot.descriptionRich)&&<RichTextRenderer value={lot.descriptionRich} fallback={lot.description??""} className="mt-3 text-sm"/>}{lot.entryClosesAt&&<p className="mt-2 text-xs">Entrada até {date.format(new Date(lot.entryClosesAt))}</p>}</article>;})}
 {lots.some(l=>l.priceCents>0)&&<div className="space-y-2 text-xs text-app-ink-muted"><p>O total dos ingressos inclui a comissão da plataforma, descontada do repasse ao organizador. Confira o total final no Mercado Pago antes de pagar; eventuais custos de financiamento são informados pelo provedor.</p><p>Reembolsos e cancelamentos: consulte as regras do evento e os seus direitos legais. Acompanhe solicitações na carteira, sem compartilhar o QR Code.</p></div>}{lots.some(l=>l.priceCents>0)&&<p className="text-xs text-app-ink-muted">{mode==="test"?"Vendas pagas em ambiente de teste. ":"Pagamento seguro pelo Mercado Pago. "}{multi?"Até "+buyerLimit+" ingresso(s) por comprador, incluindo uma cortesia.":"Um tipo de ingresso por pedido."}</p>}
 {preview?<p className="text-sm">Prévia: compras desativadas.</p>:quantity>0?<><div className="flex justify-between border-t border-app-line pt-3 font-semibold"><span>Total ({quantity})</span><span>{money(total)}</span></div>{authenticated?(total>0&&multi?<Checkout key={key} eventId={eventId} lines={lines} coupons={coupons} mode={mode} onBusyChange={setBusy}/>:<TicketRegistration key={key} eventId={eventId} lotId={lines[0].lotId} paid={total>0} priceCents={lines[0].priceCents} coupons={coupons} mode={mode} selectedQuantity={lines[0].quantity} onBusyChange={setBusy}/>):<Link className="block rounded-xl bg-app-brand p-3 text-center font-semibold text-app-brand-fg" href={"/convidado/entrar?next="+encodeURIComponent("/ingressos/"+eventId+(multi?"?cart="+encodeURIComponent(key):"?lot="+lines[0].lotId+"&quantity="+lines[0].quantity))}>Entrar para continuar</Link>}</>:<ControlButton type="button" disabled className="w-full rounded-xl bg-app-brand p-3 font-semibold text-app-brand-fg opacity-50">Selecione um ingresso</ControlButton>}</>}
 {!preview&&open&&lots.some(l=>l.maxQuantity>0)&&<a href="#comprar-ingressos" className="fixed inset-x-4 bottom-4 z-10 rounded-xl bg-app-brand p-3 text-center font-semibold text-app-brand-fg shadow-lg lg:hidden">{quantity>0?"Continuar · "+money(total):"Selecionar ingressos"}</a>}
 </section>;
}
