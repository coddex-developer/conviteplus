"use client";
import {useState} from "react";
import Link from "next/link";
import type {TicketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import TicketRegistration from "@/components/guest/ticket-registration";
type Choice={id:string;name:string;priceCents:number;available:number;maxQuantity:number;entryClosesAt:string|null};
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
const date=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
export default function TicketPurchasePanel({eventId,lots,authenticated,coupons,open,mode="test",initialLot,initialQuantity}:{eventId:string;lots:Choice[];authenticated:boolean;coupons:boolean;open:boolean;mode?:TicketMarketplaceMode;initialLot?:string;initialQuantity?:number}){
  const [selection,setSelection]=useState<{id:string;quantity:number}|null>(()=>{const lot=lots.find(l=>l.id===initialLot);return lot&&lot.maxQuantity>0?{id:lot.id,quantity:Math.min(lot.maxQuantity,Math.max(1,initialQuantity??1))}:null;});
  const [busy,setBusy]=useState(false);
  const active=lots.find(l=>l.id===selection?.id),quantity=active?Math.min(active.maxQuantity,selection?.quantity??0):0;
  function change(lot:Choice,delta:number){setSelection(previous=>{const next=Math.max(0,Math.min(lot.maxQuantity,(previous?.id===lot.id?previous.quantity:0)+delta));return next?{id:lot.id,quantity:next}:null;});}
  return <section className="space-y-4 rounded-2xl border border-app-line bg-app-surface p-4 shadow-sm sm:p-5" id="comprar-ingressos"><h2 className="font-heading text-xl font-bold">Ingressos</h2>
    {!open?<p>Inscrições encerradas.</p>:!lots.length?<p>Nenhum ingresso disponível neste momento.</p>:<>
      {lots.map(lot=><article key={lot.id} className="rounded-xl border border-app-line p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{lot.name}</h3><p className="mt-1 font-semibold">{lot.priceCents?money(lot.priceCents):"Gratuito"}</p><p className="text-xs text-app-ink-muted">{lot.available>0?`${lot.available} vagas disponíveis`:"Esgotado"}</p></div><div className="flex shrink-0 items-center gap-2"><button aria-label={"Remover "+lot.name} disabled={busy||active?.id!==lot.id||!quantity} onClick={()=>change(lot,-1)} className="size-9 rounded-lg border border-app-line disabled:opacity-40">−</button><span className="w-4 text-center tabular-nums">{active?.id===lot.id?quantity:0}</span><button aria-label={"Adicionar "+lot.name} disabled={busy||lot.maxQuantity<=0||active?.id===lot.id&&quantity>=lot.maxQuantity} onClick={()=>change(lot,1)} className="size-9 rounded-lg border border-app-line disabled:opacity-40">+</button></div></div>{lot.entryClosesAt&&<p className="mt-2 text-xs">Entrada até {date.format(new Date(lot.entryClosesAt))}</p>}</article>)}
      {lots.some(l=>l.priceCents>0)&&<p className="text-xs text-app-ink-muted">{mode==="test"?"Vendas pagas em ambiente de teste. ":"Pagamento seguro pelo Mercado Pago. "}Um tipo de ingresso por pedido.</p>}
      {active&&quantity>0?<><div className="flex justify-between border-t border-app-line pt-3 font-semibold"><span>Total</span><span>{money(active.priceCents*quantity)}</span></div>{authenticated?<TicketRegistration key={active.id+"-"+quantity} eventId={eventId} lotId={active.id} paid={active.priceCents>0} priceCents={active.priceCents} coupons={coupons} mode={mode} maxQuantity={active.maxQuantity} selectedQuantity={quantity} onBusyChange={setBusy}/>:<Link className="block rounded-xl bg-app-brand p-3 text-center font-semibold text-white" href={"/convidado/entrar?next="+encodeURIComponent("/ingressos/"+eventId+"?lot="+encodeURIComponent(active.id)+"&quantity="+quantity)}>Entrar para continuar</Link>}</>:<button type="button" disabled className="w-full rounded-xl bg-app-brand p-3 font-semibold text-white opacity-50">Selecione um ingresso</button>}
    </>}
    {open&&lots.some(l=>l.maxQuantity>0)&&<a href="#comprar-ingressos" className="fixed inset-x-4 bottom-4 z-10 rounded-xl bg-app-brand p-3 text-center font-semibold text-white shadow-lg lg:hidden">{quantity>0?"Continuar · "+money((active?.priceCents??0)*quantity):"Selecionar ingressos"}</a>}
  </section>;
}
