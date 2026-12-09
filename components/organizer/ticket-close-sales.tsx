"use client";
import { ControlButton } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import {useState} from "react";
import {useRouter} from "next/navigation";
export default function TicketCloseSales({eventId,closed}:{eventId:string;closed:boolean}){
 const {confirmAction,confirmationDialog}=useConfirmAction();
 const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function close(){if(busy||!(await confirmAction("Encerrar definitivamente as novas vendas deste evento? Ingressos existentes continuam válidos. Pedidos pendentes ainda serão conciliados.",{title:"Encerrar vendas do evento?",confirmLabel:"Encerrar vendas"})))return;setBusy(true);try{const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/tickets",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"close_sales"})});if(!r.ok)throw Error();router.refresh();}catch{setMessage("Não foi possível encerrar as vendas.");}finally{setBusy(false);}}
 return <section className="rounded-xl border p-4"><h2 className="font-semibold">Encerramento das vendas</h2>{closed?<p>Vendas encerradas. Portaria e conciliação permanecem disponíveis.</p>:<><p className="text-sm">Encerra novas inscrições sem cancelar os ingressos emitidos.</p><ControlButton type="button" disabled={busy} onClick={()=>void close()} className="mt-2 rounded-lg border px-3 py-2">Encerrar vendas</ControlButton></>}<p role="status">{message}</p>{confirmationDialog}</section>;
}
