"use client";
import {useEffect,useState} from "react";
import TicketGateLookup from "./ticket-gate-lookup";
type Overview={suspiciousActivity?:boolean;total:number;recent:{id:string;checkedInAt:string}[]};
export default function TicketGateOverview({eventId,revision=0}:{eventId:string;revision?:number}){
 return <EventGateOverview key={eventId} eventId={eventId} revision={revision}/>;
}
function EventGateOverview({eventId,revision}:{eventId:string;revision:number}){
 const [data,setData]=useState<Overview|null>(null),[stale,setStale]=useState(true);
 useEffect(()=>{let alive=true,working=false;let c:AbortController|null=null;
 async function refresh(){if(!alive||working||document.hidden)return;working=true;c=new AbortController();const timer=window.setTimeout(()=>c?.abort(),10000);
 try{const r=await fetch("/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-gate-overview",{cache:"no-store",signal:c.signal});if(!r.ok){if(alive&&[401,403,404].includes(r.status))setData(null);throw Error();}const v=await r.json();if(!Number.isSafeInteger(v.total)||v.total<0||!Array.isArray(v.recent)||v.recent.length>20||v.recent.some((x:unknown)=>!x||typeof x!=="object"||!("id" in x)||typeof x.id!=="string"||!("checkedInAt" in x)||typeof x.checkedInAt!=="string"||!Number.isFinite(Date.parse(x.checkedInAt))))throw Error();if(alive){setData(v);setStale(false);}}
 catch{if(alive)setStale(true);}finally{working=false;window.clearTimeout(timer);}}
 void refresh();const timer=window.setInterval(()=>void refresh(),10000);return()=>{alive=false;c?.abort();window.clearInterval(timer);};},[eventId,revision]);
 return <div className="rounded-xl border p-3"><p className="text-sm">Entradas confirmadas no evento</p><p className="text-2xl font-bold">{data?.total??"—"}</p>{data?.suspiciousActivity&&<p role="alert" className="my-2 rounded-lg border p-3 text-sm">Foram identificadas recusas repetidas nos últimos quinze minutos. Confira os ingressos e a equipe autorizada; continue validando cada entrada com o servidor.</p>}{stale&&<p className="text-xs">Contagem não atualizada. Nunca autorize entrada com base neste contador.</p>}{data&&<details><summary>Últimas entradas</summary>{data.recent.map(row=><p key={row.id} className="text-xs break-all">{new Date(row.checkedInAt).toLocaleString("pt-BR")} · {row.id}</p>)}</details>}<TicketGateLookup eventId={eventId}/></div>;
}
