"use client";
import {useRef,useState} from "react";
import TicketScanner from "./ticket-scanner";
import {isTicketTokenFormat} from "@/lib/ticketing/token-format";
const labels:Record<string,string>={TICKET_ALREADY_USED:"Ingresso já utilizado",INVALID_TICKET:"Ingresso inválido ou de outro evento",TICKET_CODE_EXPIRED:"Código expirado",TICKET_CANCELLED:"Ingresso cancelado",TICKET_NOT_APPROVED:"Pagamento não aprovado",ENTRY_DEADLINE_PASSED:"Horário de entrada encerrado",FORBIDDEN:"Acesso revogado",EVENT_UNAVAILABLE:"Evento indisponível"};
export default function TicketGate({eventId}:{eventId:string}){
 const [token,setToken]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[approved,setApproved]=useState(false);
 const lock=useRef(false);
 async function check(){
 if(lock.current||!isTicketTokenFormat(token))return;
 lock.current=true;setBusy(true);setApproved(false);setMessage("");
 try{const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-check-in",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token}),cache:"no-store"});const data=await r.json().catch(()=>({}));const valid=r.ok&&data.code==="CHECK_IN_APPROVED"&&typeof data.checkedInAt==="string"&&Number.isFinite(Date.parse(data.checkedInAt));setApproved(valid);setMessage(valid?"Entrada autorizada pelo servidor.":(labels[data.code]??"Validação indisponível")+". Não autorize a entrada.");}catch{setMessage("Sem confirmação do servidor. Não autorize a entrada.");}finally{setToken("");lock.current=false;setBusy(false);}
 }
 return <section className="space-y-4 rounded-xl border border-app-line p-4"><TicketScanner onScan={value=>{if(!lock.current){setToken(value);setApproved(false);setMessage("");}}}/><label>Código ConvitePlus<input autoComplete="off" maxLength={43} value={token} onChange={e=>{setToken(e.target.value);setApproved(false);setMessage("");}} className="block w-full rounded-lg border p-3"/></label><button type="button" disabled={busy||!isTicketTokenFormat(token)} onClick={()=>void check()} className="min-h-11 rounded-lg border px-3 font-semibold">Validar entrada</button><p role="status" className={approved?"font-bold text-green-700":"font-bold text-red-700"}>{message}</p></section>;
}
