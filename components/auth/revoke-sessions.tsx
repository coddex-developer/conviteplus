"use client";
import { ControlButton } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import {useRef,useState} from "react";
const endpoints={guest:"/api/guest/auth/session",organizer:"/api/organizador/auth",admin:"/api/auth"} as const;
const destinations={guest:"/convidado/entrar",organizer:"/entrar",admin:"/admin/entrar"} as const;
export default function RevokeSessions({role}:{role:keyof typeof endpoints}){
 const {confirmAction,confirmationDialog}=useConfirmAction();
 const lock=useRef(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function revoke(){
  if(lock.current||!(await confirmAction("Encerrar todas as sessões desta conta, inclusive neste dispositivo?",{title:"Encerrar sessões?",confirmLabel:"Encerrar todas"})))return;
  lock.current=true;setBusy(true);setMessage("");
  try{const r=await fetch(endpoints[role]+"?scope=all",{method:"DELETE",cache:"no-store"});if(!r.ok)throw Error();window.location.replace(destinations[role]);}
  catch{setMessage("Não foi possível encerrar todas as sessões. Tente novamente.");lock.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border border-app-line bg-app-surface p-5"><h2 className="font-heading text-lg font-semibold">Sessões e dispositivos</h2><p className="text-sm text-app-ink-muted">Se suspeitar de acesso indevido, encerre todas as sessões desta conta. Será necessário entrar novamente.</p><ControlButton type="button" disabled={busy} onClick={()=>void revoke()} className="min-h-11 rounded-xl border border-app-line px-4 font-semibold">{busy?"Encerrando…":"Sair de todos os dispositivos"}</ControlButton><p role="status">{message}</p>{confirmationDialog}</section>;
}
