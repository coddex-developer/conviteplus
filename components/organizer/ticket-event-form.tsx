"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {useTicketTextDraft} from "./use-ticket-text-draft";
import {RichTextEditor} from "@/components/ui/rich-text/rich-text-editor";
import {type RichDocument,validateRichDocument} from "@/lib/rich-text/document";
import type {TicketTextDraft} from "@/lib/ticketing/text-draft";
import { StudioImageCrop } from "@/components/organizer/studio-image-crop";
import { uploadCover } from "@/lib/studio-local-cover";
import { SchedulePicker } from "@/components/ui/schedule-picker";
import { Input } from "@/components/ui/field";
import { dateStringInTimeZone, parseEventDateTime } from "@/lib/timezone";
import { localDateTimeValue } from "@/lib/event-schedule";
type Initial = { id: string; published?:boolean; eventName: string; dateOfEvent: string; timeOfEvent: string; addressOfEvent: string; city: string; state: string; image: string; locationUrl: string; ticketDescription: string; ticketDescriptionRich?:unknown; ticketCategory: string; ticketAgeRating: string; ticketEndsAt: string | null };
const field = "mt-1 block w-full rounded-xl border border-app-line bg-app-surface p-3";
const states = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const categories=["Festas e baladas","Shows e música","Cursos e workshops","Conferências","Esportes","Cultura e arte","Gastronomia","Beneficentes","Outros"];
export default function TicketEventForm({ initial, draftScope }: { initial?: Initial; draftScope?:string }) {
  const router = useRouter();
  const lock = useRef(false);
  const formRef=useRef<HTMLFormElement>(null);
  const [description,setDescription]=useState(initial?.ticketDescription??""),[descriptionRich,setDescriptionRich]=useState<RichDocument|undefined>(()=>validateRichDocument(initial?.ticketDescriptionRich)??undefined);
  const [eventDate,setEventDate]=useState(initial?.dateOfEvent??""),[eventTime,setEventTime]=useState(initial?.timeOfEvent??""),[endsAt,setEndsAt]=useState(localDateTimeValue(initial?.ticketEndsAt));
  const restore=useCallback((fields:TicketTextDraft)=>{setDescription(fields.ticketDescription);setDescriptionRich(fields.ticketDescriptionRich);setEventDate(fields.dateOfEvent);setEventTime(fields.timeOfEvent);setEndsAt(fields.endsAt);},[]);
  const draft=useTicketTextDraft(!initial&&Boolean(draftScope),formRef,restore);
  const [cropping,setCropping]=useState(false);

  const [file,setFile] = useState<File|null>(null), [preview,setPreview] = useState(initial?.image ?? ""), [uploaded,setUploaded] = useState<string|null>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState(""), [progress,setProgress] = useState<number|null>(null);
  useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if(lock.current)return;
    if(initial?.published&&!window.confirm("Alterar um evento já publicado? Os ingressos mantêm suas condições. Participantes serão avisados quando necessário."))return; lock.current=true;setBusy(true);setError("");
    const form = new FormData(e.currentTarget);
    const get=(key:string)=>String(form.get(key)??"").trim();
    try {
      const start=parseEventDateTime(get("dateOfEvent"),get("timeOfEvent"));
      const end=get("endsAt")?parseEventDateTime(get("endsAt").slice(0,10),get("endsAt").slice(11,16)):null;
      if(!/^\d{2}:\d{2}$/.test(get("timeOfEvent"))||!start || (get("endsAt")&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(get("endsAt"))||!end||end<=start)))throw new Error("Confira o início e o encerramento do evento.");
      let image=uploaded??initial?.image??"/images/logo.png";
      if(file&&!uploaded){setProgress(0);image=await uploadCover(file,setProgress);setUploaded(image);}
      const fields={eventName:get("eventName"),dateOfEvent:get("dateOfEvent"),timeOfEvent:get("timeOfEvent"),addressOfEvent:get("addressOfEvent"),city:get("city"),state:get("state"),locationUrl:get("locationUrl"),image,ticketDescription:description,...(descriptionRich?{ticketDescriptionRich:descriptionRich}:{}),ticketCategory:get("ticketCategory"),ticketAgeRating:get("ticketAgeRating"),ticketEndsAt:end?.toISOString()??null};
      const payload=initial?{...fields,...(initial.published?{confirmTicketChange:true}:{})}:{...fields,ticketingMode:true,allowOpenList:false,allowCompanions:false,allowRsvpChanges:false,companionPolicy:"none",rsvpDeadline:null};
      const response=await fetch(initial?"/api/organizador/eventos/"+encodeURIComponent(initial.id):"/api/organizador/eventos",{method:initial?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const data=await response.json();
      if(!response.ok||!data.event?._id)throw new Error(data.issues?.[0]?.message??data.message??"Não foi possível salvar o evento.");
      await draft.clearSaved();
      router.replace("/organizador/eventos/"+encodeURIComponent(data.event._id)+"/ingressos");router.refresh();
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");}finally{lock.current=false;setBusy(false);setProgress(null);}
  }
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href={initial?"/organizador/eventos/"+initial.id+"/ingressos":"/organizador/eventos/novo"} className="text-sm font-semibold text-app-brand-ink">← Voltar</Link>
    {!initial&&<ol className="studio-stepper" aria-label="Etapas de criação de ingressos">{["Informações","Ingressos","Lotes","Revisão","Publicação"].map((label,index)=><li key={label}><button type="button" disabled={index!==0} aria-current={index===0?"step":undefined} className={index===0?"is-current":""}><span className="studio-stepper__number">{index+1}</span><span>{label}</span></button></li>)}</ol>}
    <form ref={formRef} onChange={()=>draft.remember({ticketDescription:description,ticketDescriptionRich:descriptionRich})} onSubmit={save} className="space-y-5 rounded-2xl border border-app-line bg-app-surface p-4 sm:p-7">
      <div className="studio-heading"><p>{initial?"Editar evento":"Etapa 1 de 5 · Informações"}</p><h1>{initial?"Editar informações":"Informações do evento"}</h1><span>Adicione os dados e o banner de divulgação. A página de vendas terá o visual padrão ConvitePlus.</span></div>
      <fieldset disabled={busy||!draft.ready} className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">Nome do evento<input required name="eventName" defaultValue={initial?.eventName} maxLength={150} className={field}/></label>
        <label>Categoria<input name="ticketCategory" list="ticket-categories" defaultValue={initial?.ticketCategory} maxLength={80} placeholder="Escolha ou digite uma categoria" className={field}/><datalist id="ticket-categories">{categories.map(category=><option key={category} value={category}/>)}</datalist></label>
        <label>Classificação etária<select name="ticketAgeRating" defaultValue={initial?.ticketAgeRating??""} className={field}><option value="">Não informada</option>{["Livre","10 anos","12 anos","14 anos","16 anos","18 anos"].map(a=><option key={a}>{a}</option>)}</select></label>
        <label className="sm:col-span-2">Banner de divulgação{preview&&<img src={preview} alt="Prévia da divulgação" className="mt-2 max-h-72 w-full rounded-xl bg-app-surface-muted object-contain"/>}<input type="file" accept="image/jpeg,image/png,image/webp" className={field} onChange={e=>{const selected=e.target.files?.[0];if(!selected)return;if(selected.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(selected.type)){setError("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");e.target.value="";return;}setFile(selected);setUploaded(null);setError("");}}/><small>Imagem opcional, sem recorte obrigatório.</small></label>
        {file&&<div className="sm:col-span-2"><button type="button" onClick={()=>setCropping(true)} className="min-h-11 rounded-xl border border-app-line px-4 font-semibold">Recortar banner</button></div>}
        <div className="space-y-1"><label htmlFor="ticket-event-date">Data de início</label><SchedulePicker id="ticket-event-date" name="dateOfEvent" label="Data de início do evento" compact required disabled={busy||!draft.ready} min={initial?.published?undefined:dateStringInTimeZone()} value={eventDate} onChange={value=>{setEventDate(value);draft.remember({dateOfEvent:value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/></div>
        <div className="space-y-1"><label htmlFor="ticket-event-time">Horário de início</label><Input id="ticket-event-time" type="time" required name="timeOfEvent" value={eventTime} min={!initial?.published&&eventDate===dateStringInTimeZone()?localDateTimeValue(new Date()).slice(11,16):undefined} className="h-11 min-w-0 px-2" onChange={e=>{e.stopPropagation();setEventTime(e.target.value);draft.remember({timeOfEvent:e.target.value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/></div>
        <div className="space-y-1 sm:col-span-2"><label htmlFor="ticket-event-end">Encerramento (opcional)</label><SchedulePicker id="ticket-event-end" name="endsAt" label="Encerramento do evento" withTime disabled={busy||!draft.ready} min={eventDate?(eventDate+(eventTime?"T"+eventTime:"")):undefined} value={endsAt} onChange={value=>{setEndsAt(value);draft.remember({endsAt:value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/><small>Horários de Brasília.</small></div>
        <label className="sm:col-span-2">Local e endereço<input required name="addressOfEvent" defaultValue={initial?.addressOfEvent} className={field}/></label>
        <label>Cidade<input required name="city" defaultValue={initial?.city} className={field}/></label>
        <label>Estado<select required name="state" defaultValue={initial?.state??""} className={field}><option value="">Selecione</option>{states.map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="sm:col-span-2">Link do Google Maps (opcional)<input type="url" name="locationUrl" defaultValue={initial?.locationUrl} className={field}/></label>
        <div className="sm:col-span-2"><input type="hidden" name="ticketDescription" value={description}/><RichTextEditor actionTarget="#ticket-purchase" id="ticket-description" label="Sobre o evento" disabled={busy||!draft.ready} value={descriptionRich} fallback={description} saveState={draft.message||undefined} placeholder="Descreva as atrações e o que o público pode esperar." onChange={(doc,text)=>{setDescription(text.slice(0,10000));setDescriptionRich(doc);draft.remember({ticketDescription:text.slice(0,10000),ticketDescriptionRich:doc});}}/></div>
      </fieldset>
      {!initial&&draftScope&&<p role="status" className="text-sm text-app-ink-muted">{draft.message||"O texto é salvo automaticamente na sua conta. O banner é enviado ao salvar o evento."}</p>}
      {cropping&&file&&<StudioImageCrop file={file} onClose={()=>setCropping(false)} onApply={async dataUrl=>{const blob=await (await fetch(dataUrl)).blob();setFile(new File([blob],"banner.jpg",{type:"image/jpeg"}));setUploaded(null);}}/>}
      {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}{progress!==null&&<p role="status">Enviando banner: {progress}%</p>}
      <div className="studio-navigation"><Link href={initial?"/organizador/eventos/"+initial.id+"/ingressos":"/organizador/eventos/novo"} className="min-h-11 rounded-xl border border-app-line px-4 py-2 font-semibold">← Voltar</Link><span className="studio-navigation__progress">{initial?"":"1 de 5"}</span><button disabled={busy||!draft.ready} className="min-h-11 rounded-xl bg-app-brand px-5 py-3 font-semibold text-white disabled:opacity-50">{busy?"Salvando…":initial?"Salvar informações":"Continuar →"}</button></div>
    </form>
  </main>;
}
