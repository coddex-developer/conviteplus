"use client";
import { ControlButton, ControlInput, ControlTextarea } from "@/components/ui/controls";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import { useOrganizerFinancialRequest } from "./use-financial-mfa";
export default function TicketCancellation({eventId,cancelled,canRefund,canAutoRefund=false,autoRefundAuthorized=false}:{eventId:string;cancelled:boolean;canRefund:boolean;canAutoRefund?:boolean;autoRefundAuthorized?:boolean}) {
 const router=useRouter(), lock=useRef(false);
 const mfa=useOrganizerFinancialRequest();
 const [autoRefund,setAutoRefund]=useState(false);
 const [open,setOpen]=useState(false),[reason,setReason]=useState(""),[confirmation,setConfirmation]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function send() {
  if(lock.current)return;
  lock.current=true;setBusy(true);setMessage("");
  try{
   const body=JSON.stringify(cancelled?{action:"process",confirmed:true}:{action:"cancel",confirmation,reason,autoRefund});
   const response=await mfa.request(()=>fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-cancellation",{method:"POST",headers:{"Content-Type":"application/json"},body}));
   if(!response)return;
   const data=await response.json().catch(()=>({}));
   const labels:Record<string,string>={CANCELLED:"Evento cancelado. Inscrições e portaria bloqueadas.",CONFIRMED:"Uma devolução foi confirmada pelo provedor.",REVIEW:"Uma devolução está em análise. Não a repita.",EMPTY:"Não há mais pedidos elegíveis neste momento. Confira as pendências no financeiro.",DEFERRED:"Pedido adiado para nova verificação; a fila pode seguir para os demais pedidos."};
   setMessage(response.ok?labels[data.code]??"Consulte o financeiro.":"Não foi possível concluir. Confira as pendências antes de tentar novamente.");
   if(response.ok){setOpen(false);router.refresh();}
  }catch{setMessage("Resultado incerto. Atualize a página e consulte o financeiro.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-4"><h2 className="font-semibold">{cancelled?"Cancelamento registrado":"Cancelar evento"}</h2><p className="text-sm">{cancelled?"Nenhuma entrada será autorizada. Os pedidos e devoluções devem ser acompanhados no financeiro.":"A ação é definitiva: fecha inscrições, bloqueia a portaria e prepara devoluções elegíveis. Não exclui o histórico."}</p>{cancelled&&autoRefundAuthorized&&<p className="text-sm font-medium">Devoluções automáticas de teste autorizadas. Acompanhe a fila no financeiro.</p>}{(!cancelled||canRefund)&&<ControlButton type="button" disabled={busy} onClick={()=>setOpen(!open)} className="min-h-11 rounded-lg border px-3 font-semibold">{cancelled?"Processar próxima devolução de teste":"Iniciar cancelamento"}</ControlButton>}{open&&<div className="space-y-2 border-t pt-3">{!cancelled?<><label>Motivo público<ControlTextarea className="block w-full rounded-lg border p-2" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><label>Digite CANCELAR EVENTO<ControlInput className="block w-full rounded-lg border p-2" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>{canAutoRefund&&<label className="flex items-start gap-2"><ControlInput type="checkbox" checked={autoRefund} onChange={e=>setAutoRefund(e.target.checked)}/><span>Autorizo processar automaticamente os reembolsos integrais elegíveis deste evento no ambiente de teste. Pendências e ingressos utilizados exigem revisão.</span></label>}</>:<p>Autorize a próxima devolução integral de teste. Valores incertos permanecem em análise.</p>}<ControlButton type="button" disabled={busy||!cancelled&&(confirmation!=="CANCELAR EVENTO"||reason.trim().length<10)} onClick={()=>void send()} className="min-h-11 rounded-lg border px-3">{busy?"Processando...":"Confirmar"}</ControlButton></div>}<p role="status" className="text-sm">{message}</p>{mfa.dialog}</section>;
}
