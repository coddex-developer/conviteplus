"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { uploadCover } from "@/lib/studio-local-cover";
import { parseEventDateTime } from "@/lib/timezone";
import { localDateTimeValue } from "@/lib/event-schedule";
type Initial = { id: string; eventName: string; dateOfEvent: string; timeOfEvent: string; addressOfEvent: string; city: string; state: string; image: string; locationUrl: string; ticketDescription: string; ticketCategory: string; ticketAgeRating: string; ticketEndsAt: string | null };
const field = "mt-1 block w-full rounded-xl border border-app-line bg-app-surface p-3";
const states = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
export default function TicketEventForm({ initial }: { initial?: Initial }) {
  const router = useRouter();
  const lock = useRef(false);
  const [file,setFile] = useState<File|null>(null), [preview,setPreview] = useState(initial?.image ?? ""), [uploaded,setUploaded] = useState<string|null>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState(""), [progress,setProgress] = useState<number|null>(null);
  useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if(lock.current)return; lock.current=true;setBusy(true);setError("");
    const form = new FormData(e.currentTarget);
    const get=(key:string)=>String(form.get(key)??"").trim();
    try {
      const start=parseEventDateTime(get("dateOfEvent"),get("timeOfEvent"));
      const end=get("endsAt")?parseEventDateTime(get("endsAt").slice(0,10),get("endsAt").slice(11,16)):null;
      if(!start || (get("endsAt")&&(!end||end<=start)))throw new Error("Confira o início e o encerramento do evento.");
      let image=uploaded??initial?.image??"/images/logo.png";
      if(file&&!uploaded){setProgress(0);image=await uploadCover(file,setProgress);setUploaded(image);}
      const fields={eventName:get("eventName"),dateOfEvent:get("dateOfEvent"),timeOfEvent:get("timeOfEvent"),addressOfEvent:get("addressOfEvent"),city:get("city"),state:get("state"),locationUrl:get("locationUrl"),image,ticketDescription:get("ticketDescription"),ticketCategory:get("ticketCategory"),ticketAgeRating:get("ticketAgeRating"),ticketEndsAt:end?.toISOString()??null};
      const payload=initial?fields:{...fields,ticketingMode:true,allowOpenList:false,allowCompanions:false,allowRsvpChanges:false,companionPolicy:"none",rsvpDeadline:null};
      const response=await fetch(initial?"/api/organizador/eventos/"+encodeURIComponent(initial.id):"/api/organizador/eventos",{method:initial?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const data=await response.json();
      if(!response.ok||!data.event?._id)throw new Error(data.issues?.[0]?.message??data.message??"Não foi possível salvar o evento.");
      router.replace("/organizador/eventos/"+encodeURIComponent(data.event._id)+"/ingressos");router.refresh();
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");}finally{lock.current=false;setBusy(false);setProgress(null);}
  }
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href={initial?"/organizador/eventos/"+initial.id+"/ingressos":"/organizador/eventos/novo"} className="text-sm font-semibold text-app-brand-ink">← Voltar</Link>
    {!initial&&<ol className="grid grid-cols-3 gap-2 text-center text-sm font-semibold"><li aria-current="step" className="rounded-xl bg-app-brand-soft p-3">1. Informações</li><li className="rounded-xl border border-app-line p-3">2. Ingressos</li><li className="rounded-xl border border-app-line p-3">3. Publicação</li></ol>}
    <form onSubmit={save} className="space-y-5 rounded-2xl border border-app-line bg-app-surface p-4 sm:p-7">
      <h1 className="font-heading text-2xl font-bold">{initial?"Editar informações":"Informações do evento"}</h1><p className="text-sm text-app-ink-muted">Adicione os dados e o banner de divulgação. A página de vendas terá o visual padrão ConvitePlus.</p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">Nome do evento<input required name="eventName" defaultValue={initial?.eventName} maxLength={150} className={field}/></label>
        <label>Categoria<input name="ticketCategory" defaultValue={initial?.ticketCategory} maxLength={80} placeholder="Ex.: Festas, shows, cursos" className={field}/></label>
        <label>Classificação etária<select name="ticketAgeRating" defaultValue={initial?.ticketAgeRating??""} className={field}><option value="">Não informada</option>{["Livre","10 anos","12 anos","14 anos","16 anos","18 anos"].map(a=><option key={a}>{a}</option>)}</select></label>
        <label className="sm:col-span-2">Banner de divulgação{preview&&<img src={preview} alt="Prévia da divulgação" className="mt-2 max-h-72 w-full rounded-xl bg-app-surface-muted object-contain"/>}<input type="file" accept="image/jpeg,image/png,image/webp" className={field} onChange={e=>{const selected=e.target.files?.[0];if(!selected)return;if(selected.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(selected.type)){setError("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");e.target.value="";return;}setFile(selected);setUploaded(null);setError("");}}/><small>Imagem opcional, sem recorte obrigatório.</small></label>
        <label>Data de início<input required type="date" name="dateOfEvent" defaultValue={initial?.dateOfEvent} className={field}/></label>
        <label>Horário de início<input required type="time" name="timeOfEvent" defaultValue={initial?.timeOfEvent} className={field}/></label>
        <label className="sm:col-span-2">Encerramento (opcional)<input type="datetime-local" name="endsAt" defaultValue={localDateTimeValue(initial?.ticketEndsAt)} className={field}/><small>Horários de Brasília.</small></label>
        <label className="sm:col-span-2">Local e endereço<input required name="addressOfEvent" defaultValue={initial?.addressOfEvent} className={field}/></label>
        <label>Cidade<input required name="city" defaultValue={initial?.city} className={field}/></label>
        <label>Estado<select required name="state" defaultValue={initial?.state??""} className={field}><option value="">Selecione</option>{states.map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="sm:col-span-2">Link do Google Maps (opcional)<input type="url" name="locationUrl" defaultValue={initial?.locationUrl} className={field}/></label>
        <label className="sm:col-span-2">Sobre o evento<textarea name="ticketDescription" rows={6} maxLength={4000} defaultValue={initial?.ticketDescription} className={field} placeholder="Descreva as atrações e o que o público pode esperar."/></label>
      </fieldset>
      {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}{progress!==null&&<p role="status">Enviando banner: {progress}%</p>}
      <button disabled={busy} className="min-h-11 rounded-xl bg-app-brand px-5 py-3 font-semibold text-white disabled:opacity-50">{busy?"Salvando…":initial?"Salvar informações":"Salvar e configurar ingressos"}</button>
    </form>
  </main>;
}
