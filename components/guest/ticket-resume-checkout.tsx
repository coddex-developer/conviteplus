"use client";
import { ControlButton } from "@/components/ui/controls";
import {useEffect,useRef,useState} from "react";
import {remainingSeconds} from "@/lib/ticketing/gate-client";
import {ticketCheckoutUrl} from "@/lib/ticketing/marketplace-mode";
export default function TicketResumeCheckout({orderId,expiresAt,label="Retomar pagamento"}:{orderId:string;expiresAt:string;label?:string}){
 const [seconds,setSeconds]=useState(()=>remainingSeconds(Date.parse(expiresAt))),[busy,setBusy]=useState(false),[error,setError]=useState("");const lock=useRef(false);
 useEffect(()=>{const tick=()=>setSeconds(remainingSeconds(Date.parse(expiresAt)));tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[expiresAt]);
 async function resume(){if(lock.current||remainingSeconds(Date.parse(expiresAt))<=0)return;lock.current=true;setBusy(true);setError("");try{const r=await fetch("/api/guest/ticket-orders/"+encodeURIComponent(orderId)+"/resume",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000)});const data=await r.json().catch(()=>null);const url=r.ok&&(data?.mode==="test"||data?.mode==="production")?ticketCheckoutUrl(data.checkoutUrl,data.mode):null;if(!url)throw Error();window.location.assign(url);}catch{setError("Não foi possível retomar. Consulte o pedido antes de tentar outro pagamento.");}finally{lock.current=false;setBusy(false);}}
 return <div className="space-y-2"><p className="text-sm tabular-nums">{seconds>0?"Tempo para continuar: "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):"Prazo encerrado. Consulte a atualização do pedido antes de fazer outra compra."}</p><ControlButton type="button" disabled={busy||seconds<=0} onClick={()=>void resume()} className="min-h-11 rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg disabled:opacity-50">{busy?"Consultando pedido…":label}</ControlButton>{error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}</div>;
}
