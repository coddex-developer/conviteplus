"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {useState} from "react";
type Ticket={id:string;name:string;lot:string;status:string;checkedInAt:string|null};
const labels:Record<string,string>={issued:"Emitido",reserved:"Pagamento pendente",used:"Já utilizado",cancelled:"Cancelado"};
export default function TicketGateLookup({eventId}:{eventId:string}){
 const [email,setEmail]=useState(""),[rows,setRows]=useState<Ticket[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function search(){setBusy(true);setRows([]);setMessage("");try{const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-gate-lookup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email}),cache:"no-store",signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok||!Array.isArray(d.tickets))throw Error();setRows(d.tickets);if(!d.tickets.length)setMessage("Nenhum ingresso encontrado neste evento.");}catch{setMessage("Consulta indisponível.");}finally{setBusy(false);}}
 return <details className="mt-3 border-t pt-3"><summary>Consultar titular</summary><p className="text-xs">Busca somente pelo e-mail exato. Esta consulta não autoriza entrada: solicite o QR Code atual na carteira.</p><form className="mt-2 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void search();}}><ControlInput aria-label="E-mail do titular" type="email" required maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setRows([]);}} disabled={busy} className="min-w-0 flex-1 rounded-lg border p-2"/><ControlButton disabled={busy} className="rounded-lg border p-2">Buscar</ControlButton></form>{rows.map(t=><div key={t.id} className="mt-2 rounded-lg border p-2 text-sm"><strong>{t.name}</strong><p>{t.lot} · {labels[t.status]??"Indisponível"}</p>{t.checkedInAt&&<p>{new Date(t.checkedInAt).toLocaleString("pt-BR")}</p>}</div>)}<p role="status">{message}</p></details>;
}
