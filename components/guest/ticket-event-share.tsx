"use client";
import { ControlButton } from "@/components/ui/controls";
import {useState} from "react";
export default function TicketEventShare({eventId,eventName}:{eventId:string;eventName:string}){
 const [message,setMessage]=useState("");
 async function share(){const url=window.location.origin+"/ingressos/"+encodeURIComponent(eventId);try{if(navigator.share){await navigator.share({title:eventName,url});return;}await navigator.clipboard.writeText(url);setMessage("Link copiado.");}catch(e){if(e instanceof Error&&e.name==="AbortError")return;setMessage("Não foi possível compartilhar. Copie o endereço da página.");}}
 return <div><ControlButton type="button" className="rounded-lg border px-3 py-2 text-sm font-semibold" onClick={()=>void share()}>Compartilhar evento</ControlButton><span role="status" className="ml-2 text-sm">{message}</span></div>;
}
