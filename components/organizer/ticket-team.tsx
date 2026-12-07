"use client";
import {useEffect,useState} from "react";
type Member={id:string;name:string;enabled:boolean};
export default function TicketTeam({eventId}:{eventId:string}){
 const [members,setMembers]=useState<Member[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const url="/api/organizador/eventos/"+encodeURIComponent(eventId)+"/ticket-team";
 useEffect(()=>{let active=true;void fetch(url,{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(active)setMembers(data.members);}).catch(()=>{if(active)setMessage("Não foi possível consultar a equipe.");});return()=>{active=false;};},[url]);
 async function change(member:Member){
 setBusy(true);setMessage("");
 try{const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:member.id,enabled:!member.enabled})});if(!r.ok)throw Error();setMembers(rows=>rows.map(row=>row.id===member.id?{...row,enabled:!row.enabled}:row));setMessage("Permissão atualizada.");}catch{setMessage("Não foi possível atualizar a permissão.");}finally{setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border border-app-line p-4"><h2 className="font-semibold">Equipe da portaria</h2><p className="text-sm">Autorize colaboradores já cadastrados nesta organização para validar ingressos somente deste evento. Esta permissão não concede novas funções financeiras.</p><a className="underline" href={"/organizador/eventos/"+encodeURIComponent(eventId)+"/portaria"}>Abrir portaria</a>{members.length===0&&<p className="text-sm">Nenhum colaborador disponível.</p>}{members.map(m=><div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"><span className="break-all">{m.name}</span><button type="button" disabled={busy} className="min-h-11 rounded-lg border px-3" onClick={()=>void change(m)}>{m.enabled?"Revogar acesso":"Autorizar"}</button></div>)}<p role="status">{message}</p></section>;
}
