"use client";
import { ControlButton } from "@/components/ui/controls";
import {useState,useRef} from "react";
export default function GoogleWalletCard({ticketId}:{ticketId:string}){
 const lock=useRef(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function save(){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage("");
  try{const r=await fetch("/api/guest/tickets/"+encodeURIComponent(ticketId)+"/google-wallet",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok||typeof d.url!=="string")throw Error();const u=new URL(d.url);if(u.origin!=="https://pay.google.com"||u.username||u.password||u.search||u.hash||!/^\/gp\/v\/save\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(u.pathname))throw Error();window.location.assign(u.href);}
  catch{setMessage("Não foi possível criar o cartão. Use a carteira do ConvitePlus.");}finally{lock.current=false;setBusy(false);}
 }
 return <div className="space-y-2 border-t border-app-line pt-3"><ControlButton type="button" disabled={busy} onClick={()=>void save()} className="min-h-11 rounded-xl border border-app-line px-3 text-sm font-semibold">{busy?"Preparando…":"Criar cartão para Google Wallet"}</ControlButton><p className="text-xs text-app-ink-muted">O cartão contém o nome do evento e um link para sua carteira. Não contém código de entrada. O estado atualizado é sempre consultado no ConvitePlus.</p><p role="status" className="text-sm">{message}</p></div>;
}
