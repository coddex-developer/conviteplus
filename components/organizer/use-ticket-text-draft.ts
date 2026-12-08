"use client";
import {useEffect,useRef,useState,type RefObject} from "react";
import {ticketDraftFields,ticketTextDraftSchema,type TicketTextDraft} from "@/lib/ticketing/text-draft";
const url="/api/organizador/ticket-draft";
export function useTicketTextDraft(enabled:boolean,form:RefObject<HTMLFormElement|null>,onRestore?:(fields:TicketTextDraft)=>void){
 const [ready,setReady]=useState(!enabled),[message,setMessage]=useState("");
 const revision=useRef<string|null>(null),active=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null),pending=useRef<TicketTextDraft|null>(null),running=useRef<Promise<void>|null>(null);
 useEffect(()=>{if(!enabled){const done=window.setTimeout(()=>setReady(true),0);return()=>window.clearTimeout(done);}let live=true;
 void (async()=>{try{const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const d=await r.json();if(!live)return;
 if(d.draft){const parsed=ticketTextDraftSchema.safeParse(d.draft.fields);if(!parsed.success||typeof d.draft.revision!=="string")throw Error();revision.current=d.draft.revision;
 for(const key of ticketDraftFields){const input=form.current?.elements.namedItem(key);if(input instanceof HTMLInputElement||input instanceof HTMLTextAreaElement||input instanceof HTMLSelectElement)input.value=parsed.data[key];}
 onRestore?.(parsed.data);
 setMessage("Rascunho recuperado da sua conta. Selecione novamente o banner, se necessário.");}
 active.current=true;
 }catch{if(live)setMessage("Rascunho automático indisponível. Você ainda pode salvar o evento manualmente.");}finally{if(live)setReady(true);}})();
 return()=>{live=false;active.current=false;if(timer.current)clearTimeout(timer.current);};},[enabled,form,onRestore]);
 function flush():Promise<void>{
 if(running.current)return running.current;
 const job=(async()=>{while(active.current&&pending.current){const fields=pending.current;pending.current=null;
 try{const r=await fetch(url,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:revision.current,fields}),cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(r.status===409){active.current=false;setMessage("O rascunho foi alterado em outra aba. Recarregue para recuperar a versão salva ou salve este evento manualmente.");return;}
 if(!r.ok)throw Error();const d=await r.json();if(typeof d.revision!=="string")throw Error();revision.current=d.revision;setMessage("Rascunho de texto salvo na sua conta.");
 }catch{pending.current??=fields;setMessage("Não foi possível salvar automaticamente. Tente editar novamente ou salve o evento.");return;}
 }})();
 running.current=job;void job.finally(()=>{if(running.current===job)running.current=null;});return job;
 }
 function remember(overrides:Partial<TicketTextDraft>={}){if(!active.current||!form.current)return;const data=new FormData(form.current),parsed=ticketTextDraftSchema.safeParse({...Object.fromEntries(ticketDraftFields.map(key=>[key,String(data.get(key)??"")])),...overrides});
 if(!parsed.success){setMessage("Confira os limites dos campos para salvar automaticamente.");return;}pending.current=parsed.data;setMessage("Salvando rascunho…");if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void flush(),800);}
 async function clearSaved(){if(timer.current)clearTimeout(timer.current);pending.current=null;active.current=false;await running.current;if(revision.current)try{await fetch(url,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:revision.current}),signal:AbortSignal.timeout(3000)});}catch{/* A saved event is never rolled back for a draft cleanup failure. */}}
 return {ready,message,remember,clearSaved};
}
