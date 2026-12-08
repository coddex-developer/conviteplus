"use client";
import { ControlInput } from "@/components/ui/controls";
import {useEffect,useRef,useState} from "react";
export default function TicketTraffic({eventId}:{eventId:string}){
 const [allowed,setAllowed]=useState(false),seen=useRef(false);
 useEffect(()=>{
 if(!allowed)return;
 const record=(kind:"view"|"select")=>{void fetch("/api/public/ingressos/"+encodeURIComponent(eventId)+"/metrics",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,consent:true}),cache:"no-store",keepalive:true}).catch(()=>{});};
 if(!seen.current){seen.current=true;record("view");}
 const selected=(e:Event)=>{if((e as CustomEvent<string>).detail===eventId)record("select");};
 window.addEventListener("conviteplus-ticket-selected",selected);
 return()=>window.removeEventListener("conviteplus-ticket-selected",selected);
 },[allowed,eventId]);
 return <label className="flex items-start gap-2 text-xs text-app-ink-muted"><ControlInput type="checkbox" checked={allowed} onChange={e=>setAllowed(e.target.checked)}/>Permitir métricas anônimas desta visita (opcional, sem cookies ou publicidade).</label>;
}
