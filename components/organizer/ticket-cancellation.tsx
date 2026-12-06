"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
export default function TicketCancellation({eventId,cancelled,canRefund}:{eventId:string;cancelled:boolean;canRefund:boolean}) {
 const router=useRouter(), lock=useRef(false);
 const [open,setOpen]=useState(false),[reason,setReason]=useState(""),[confirmation,setConfirmation]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function send() {
  if(lock.current)return;
  lock.current=true;setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-cancellation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(cancelled?{action:"process",confirmed:true}:{action:"cancel",confirmation,reason})});
   const data=await response.json().catch(()=>({}));
   const labels:Record<string,string>={CANCELLED:"Evento cancelado. Inscrições e portaria bloqueadas.",CONFIRMED:"Uma devolução foi confirmada pelo provedor.",REVIEW:"Uma devolução está em análise. Não a repita.",EMPTY:"Não há mais pedidos elegíveis na fila. Confira as pendências no financeiro."};
   setMessage(response.ok?labels[data.code]??"Consulte o financeiro.":"Não foi possível concluir. Confira as pendências antes de tentar novamente.");
   if(response.ok){setOpen(false);router.refresh();}
  }catch{setMessage("Resultado incerto. Atualize a página e consulte o financeiro.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">{cancelled?"Cancelamento registrado":"Cancelar evento"}</h2><p className="text-sm">{cancelled?"Nenhuma entrada será autorizada. Os pedidos e devoluções devem ser acompanhados no financeiro.":"A ação é definitiva: fecha inscrições, bloqueia a portaria e prepara devoluções elegíveis. Não exclui o histórico."}</p>{(!cancelled||canRefund)&&<button type="button" disabled={busy} onClick={()=>setOpen(!open)} className="min-h-11 rounded-lg border px-3 font-semibold">{cancelled?"Processar próxima devolução de teste":"Iniciar cancelamento"}</button>}{open&&<div className="space-y-2 border-t pt-3">{!cancelled?<><label>Motivo público<textarea className="block w-full rounded-lg border p-2" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><label>Digite CANCELAR EVENTO<input className="block w-full rounded-lg border p-2" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label></>:<p>Autorize a próxima devolução integral de teste. Valores incertos permanecem em análise.</p>}<button type="button" disabled={busy||!cancelled&&(confirmation!=="CANCELAR EVENTO"||reason.trim().length<10)} onClick={()=>void send()} className="min-h-11 rounded-lg border px-3">{busy?"Processando...":"Confirmar"}</button></div>}<p role="status" className="text-sm">{message}</p></section>;
}
