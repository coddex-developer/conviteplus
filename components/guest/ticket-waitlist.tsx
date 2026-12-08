"use client";
import { ControlButton } from "@/components/ui/controls";
import {useState} from "react";
import {useRouter} from "next/navigation";
export default function TicketWaitlist({eventId,joined}:{eventId:string;joined:boolean}){
 const router=useRouter();const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function send(){setBusy(true);setMessage("");try{const r=await fetch("/api/guest/events/"+encodeURIComponent(eventId)+"/ticket-waitlist",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:joined?"leave":"join"})});if(!r.ok)throw Error();setMessage(joined?"Você saiu da lista.":"Cadastro confirmado. Nenhuma vaga está reservada.");router.refresh();}catch{setMessage("Lista indisponível. Atualize a página e confira as vagas.");}finally{setBusy(false);}}
 return <section className="space-y-2 rounded-xl border p-3"><h2 className="font-semibold">Lista de espera</h2><p className="text-sm">Cadastre-se para consultar futuras vagas. O cadastro não é um ingresso nem garante reserva.</p><ControlButton type="button" disabled={busy} onClick={()=>void send()} className="min-h-11 rounded-lg border px-3 font-semibold">{joined?"Sair da lista de espera":"Entrar na lista de espera"}</ControlButton><p role="status">{message}</p></section>;
}
