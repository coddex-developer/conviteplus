"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
export default function TicketCloseSales({eventId,closed}:{eventId:string;closed:boolean}){
 const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function close(){if(busy||!window.confirm("Encerrar definitivamente as novas vendas deste evento? Ingressos existentes continuam válidos. Pedidos pendentes ainda serão conciliados."))return;setBusy(true);try{const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/tickets",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"close_sales"})});if(!r.ok)throw Error();router.refresh();}catch{setMessage("Não foi possível encerrar as vendas.");}finally{setBusy(false);}}
 return <section className="rounded-xl border p-4"><h2 className="font-semibold">Encerramento das vendas</h2>{closed?<p>Vendas encerradas. Portaria e conciliação permanecem disponíveis.</p>:<><p className="text-sm">Encerra novas inscrições sem cancelar os ingressos emitidos.</p><button type="button" disabled={busy} onClick={()=>void close()} className="mt-2 rounded-lg border px-3 py-2">Encerrar vendas</button></>}<p role="status">{message}</p></section>;
}
