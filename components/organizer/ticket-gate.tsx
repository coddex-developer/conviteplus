"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {useEffect,useRef,useState} from "react";
import TicketScanner from "./ticket-scanner";
import TicketGateOverview from "./ticket-gate-overview";
import {isTicketTokenFormat} from "@/lib/ticketing/token-format";
import {isApprovedCheckIn} from "@/lib/ticketing/gate-client";
const labels:Record<string,string>={TICKET_ALREADY_USED:"Ingresso já utilizado",INVALID_TICKET:"Ingresso inválido ou de outro evento",TICKET_CODE_EXPIRED:"Código expirado",TICKET_CANCELLED:"Ingresso cancelado",TICKET_NOT_APPROVED:"Pagamento não aprovado",ENTRY_DEADLINE_PASSED:"Horário de entrada encerrado",FORBIDDEN:"Acesso revogado",EVENT_UNAVAILABLE:"Evento indisponível",RATE_LIMITED:"Limite de consultas atingido"};
export default function TicketGate({eventId}:{eventId:string}){
 const [token,setToken]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[outcome,setOutcome]=useState<"idle"|"approved"|"denied"|"uncertain">("idle"),[full,setFull]=useState(false);
 const lock=useRef(false),halted=useRef(false),root=useRef<HTMLElement>(null),audio=useRef<AudioContext|null>(null);
 useEffect(()=>{const change=()=>setFull(document.fullscreenElement===root.current);document.addEventListener("fullscreenchange",change);return()=>{document.removeEventListener("fullscreenchange",change);void audio.current?.close().catch(()=>{});};},[]);
 async function enableSound(){try{audio.current??=new AudioContext();await audio.current.resume();}catch{}}
 function signal(approved:boolean){try{navigator.vibrate?.(approved?100:[120,80,120]);const ctx=audio.current;if(ctx?.state==="running"){const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=approved?880:220;gain.gain.value=.10;osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.16);}}catch{}}
 async function check(value:string,source:"scan"|"manual"="scan"){
  if(lock.current||halted.current||!isTicketTokenFormat(value))return;
  lock.current=true;setBusy(true);setOutcome("idle");setMessage("Validando com o servidor…");
  const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),12000);
  try{
   const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-check-in",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:value,source}),cache:"no-store",signal:controller.signal});
   const data=await r.json().catch(()=>null);
   if(isApprovedCheckIn(r.ok,data)){setOutcome("approved");setMessage("Entrada autorizada pelo servidor.");signal(true);}
   else if(r.status>=400&&r.status<500&&data&&typeof data.code==="string"&&labels[data.code]){setOutcome("denied");setMessage(labels[data.code]+". Não autorize a entrada.");signal(false);}
   else throw Error("uncertain");
  }catch{halted.current=true;setOutcome("uncertain");setMessage("Sem confirmação conclusiva. Não autorize a entrada. Consulte o histórico antes de continuar.");signal(false);}
  finally{window.clearTimeout(timer);setToken("");lock.current=false;setBusy(false);}
 }
 async function toggleFull(){try{if(document.fullscreenElement===root.current)await document.exitFullscreen();else if(root.current?.requestFullscreen)await root.current.requestFullscreen();}catch{}}
 return <section ref={root} className="space-y-4 rounded-xl border border-app-line bg-app-surface p-4 overflow-auto"><div className="flex flex-wrap gap-2"><ControlButton type="button" className="rounded-lg border p-2" onClick={()=>void enableSound()}>Ativar sons</ControlButton><ControlButton type="button" className="rounded-lg border p-2" onClick={()=>void toggleFull()}>{full?"Sair da tela cheia":"Tela cheia"}</ControlButton></div><TicketGateOverview eventId={eventId}/><p role="status" aria-live="polite" className={"rounded-xl border p-4 font-bold "+(outcome==="approved"?"text-app-success-ink":outcome==="idle"?"":"text-app-danger-ink")}>{message||"Aguardando ingresso"}</p><TicketScanner continuous onScan={check} paused={busy||outcome==="uncertain"}/>{outcome==="uncertain"&&<ControlButton type="button" className="border rounded-lg p-3" onClick={()=>{halted.current=false;setOutcome("idle");setMessage("");}}>Reconhecer aviso e continuar</ControlButton>}<form onSubmit={e=>{e.preventDefault();void check(token,"manual");}}><label>Código ConvitePlus<ControlInput autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={43} value={token} disabled={busy||outcome==="uncertain"} onChange={e=>setToken(e.target.value)} className="block w-full rounded-lg border p-3"/></label><ControlButton type="submit" disabled={busy||outcome==="uncertain"||!isTicketTokenFormat(token)} className="min-h-11 rounded-lg border px-3 font-semibold">Validar entrada</ControlButton></form></section>;
}
