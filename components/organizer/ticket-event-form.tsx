"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import {TimePicker} from "@/components/ui/time-picker";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {RichTextEditor} from "@/components/ui/rich-text/rich-text-editor";
import {type RichDocument,validateRichDocument} from "@/lib/rich-text/document";
import {useTicketTextDraft} from "./use-ticket-text-draft";
import { SchedulePicker } from "@/components/ui/schedule-picker";
import type { TicketTextDraft } from "@/lib/ticketing/text-draft";
import { StudioImageCrop } from "@/components/organizer/studio-image-crop";
import { uploadCover,readLocalCover,saveLocalCover,removeLocalCover,saveTicketCover,ticketDraftCoverKey,pendingCoverKey } from "@/lib/studio-local-cover";
import { dateStringInTimeZone, parseEventDateTime } from "@/lib/timezone";
import { localDateTimeValue } from "@/lib/event-schedule";
type Initial = { id: string; published?:boolean; localCoverPending?:boolean; eventName: string; dateOfEvent: string; timeOfEvent: string; addressOfEvent: string; city: string; state: string; image: string; locationUrl: string; ticketDescription: string; ticketDescriptionRich?:unknown; ticketCategory: string; ticketAgeRating: string; ticketEndsAt: string | null };
const field = "mt-1 block w-full rounded-xl border border-app-line bg-app-surface p-3";
const states = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const categories=["Festas e baladas","Shows e música","Cursos e workshops","Conferências","Esportes","Cultura e arte","Gastronomia","Beneficentes","Outros"];
export default function TicketEventForm({ initial, draftScope }: { initial?: Initial; draftScope?:string }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const router = useRouter();
  const lock = useRef(false);
  const formRef=useRef<HTMLFormElement>(null);
  const [eventDate,setEventDate]=useState(initial?.dateOfEvent??""),[eventTime,setEventTime]=useState(initial?.timeOfEvent??""),[endsAt,setEndsAt]=useState(localDateTimeValue(initial?.ticketEndsAt));
  const [description,setDescription]=useState(initial?.ticketDescription??""),[descriptionRich,setDescriptionRich]=useState<RichDocument|undefined>(()=>validateRichDocument(initial?.ticketDescriptionRich)??undefined);
  const restoreDates=useCallback((fields:TicketTextDraft)=>{setDescription(fields.ticketDescription);setDescriptionRich(fields.ticketDescriptionRich);setEventDate(fields.dateOfEvent);setEventTime(fields.timeOfEvent);setEndsAt(fields.endsAt);},[]);
  const draft=useTicketTextDraft(!initial&&Boolean(draftScope),formRef,restoreDates);
  const [cropping,setCropping]=useState(false);
  const coverKey=initial?pendingCoverKey(initial.id):ticketDraftCoverKey(draftScope??"");
  const [coverPending,setCoverPending]=useState(Boolean(initial?.localCoverPending));
  const [coverReady,setCoverReady]=useState(false);

  const [file,setFile] = useState<File|null>(null), [preview,setPreview] = useState(initial?.image ?? ""), [uploaded,setUploaded] = useState<string|null>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState(""), [progress,setProgress] = useState<number|null>(null);
  useEffect(()=>{let active=true;void readLocalCover(coverKey).then(async cover=>{if(!active||!cover)return;const blob=await (await fetch(cover.dataUrl)).blob();if(!active)return;setFile(new File([blob],"banner",{type:blob.type}));setPreview(cover.dataUrl);setCoverPending(true);}).catch(()=>{}).finally(()=>{if(active)setCoverReady(true);});return()=>{active=false;};},[coverKey]);
  async function selectCover(selected:File){setCoverReady(false);try{const dataUrl=await saveTicketCover(coverKey,selected);setFile(selected);setPreview(dataUrl);setCoverPending(true);setUploaded(null);setError("");}catch(e){setError(e instanceof Error?e.message:"Não foi possível guardar o banner neste navegador.");}finally{setCoverReady(true);}}
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if(lock.current)return;
    const form = new FormData(e.currentTarget);
    if(initial?.published&&!(await confirmAction("Alterar um evento já publicado? Os ingressos mantêm suas condições. Participantes serão avisados quando necessário.",{title:"Salvar evento publicado?",confirmLabel:"Salvar alterações",destructive:false})))return;
    if(lock.current)return;lock.current=true;setBusy(true);setError("");
    const get=(key:string)=>String(form.get(key)??"").trim();
    try {
      const start=parseEventDateTime(get("dateOfEvent"),get("timeOfEvent"));
      const end=get("endsAt")?parseEventDateTime(get("endsAt").slice(0,10),get("endsAt").slice(11,16)):null;
      if(!/^\d{2}:\d{2}$/.test(get("timeOfEvent"))||!start || (get("endsAt")&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(get("endsAt"))||!end||end<=start)))throw new Error("Confira o início e o encerramento do evento.");
      let image=uploaded??initial?.image??"/images/logo.png";
      if(initial?.published&&file&&!uploaded){setProgress(0);image=await uploadCover(file,setProgress);setUploaded(image);}
      const fields={eventName:get("eventName"),dateOfEvent:get("dateOfEvent"),timeOfEvent:get("timeOfEvent"),addressOfEvent:get("addressOfEvent"),city:get("city"),state:get("state"),locationUrl:get("locationUrl"),image,localCoverPending:!initial?.published&&coverPending,ticketDescription:description,...(descriptionRich?{ticketDescriptionRich:descriptionRich}:{}),ticketCategory:get("ticketCategory"),ticketAgeRating:get("ticketAgeRating"),ticketEndsAt:end?.toISOString()??null};
      const payload=initial?{...fields,...(initial.published?{confirmTicketChange:true}:{})}:{...fields,ticketingMode:true,allowOpenList:false,allowCompanions:false,allowRsvpChanges:false,companionPolicy:"none",rsvpDeadline:null};
      const response=await fetch(initial?"/api/organizador/eventos/"+encodeURIComponent(initial.id):"/api/organizador/eventos",{method:initial?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const data=await response.json();
      if(!response.ok||!data.event?._id)throw new Error(data.issues?.[0]?.message??data.message??"Não foi possível salvar o evento.");
      if(!initial?.published&&coverPending&&!initial){const stored=await readLocalCover(coverKey);if(stored){try{await saveLocalCover(pendingCoverKey(data.event._id),stored);await removeLocalCover(coverKey);}catch{/* The event was already created. Keep the original local copy and do not create a duplicate. */}}}
      if(initial?.published)await removeLocalCover(coverKey).catch(()=>{});
      await draft.clearSaved();
      router.replace("/organizador/eventos/"+encodeURIComponent(data.event._id)+"/ingressos");router.refresh();
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");}finally{lock.current=false;setBusy(false);setProgress(null);}
  }
  return <section className="studio-shell ticket-studio-shell">
    
    {!initial&&<ol className="studio-stepper ticket-studio-stepper" aria-label="Etapas de criação de ingressos">{["Informações","Ingressos","Lotes","Revisão","Publicação"].map((label,index)=><li key={label}><ControlButton type="button" disabled={index!==0} aria-current={index===0?"step":undefined} className={index===0?"is-current":""}><span className="studio-stepper__number">{index+1}</span><span>{label}</span></ControlButton></li>)}</ol>}
    <div className="studio-workspace"><form ref={formRef} onChange={()=>draft.remember({ticketDescription:description,ticketDescriptionRich:descriptionRich})} onSubmit={save} className="studio-panel">
      <div className="studio-heading"><p>{initial?"Editar evento":"Etapa 1 de 5 · Informações"}</p><h1>{initial?"Editar informações":"Informações do evento"}</h1><span>Adicione os dados e o banner de divulgação. A página de vendas terá o visual padrão ConvitePlus.</span></div>
      <fieldset disabled={busy||!draft.ready||!coverReady} className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">Nome do evento<ControlInput required name="eventName" defaultValue={initial?.eventName} maxLength={150} className={field}/></label>
        <label>Categoria<ControlInput name="ticketCategory" list="ticket-categories" defaultValue={initial?.ticketCategory} maxLength={80} placeholder="Escolha ou digite uma categoria" className={field}/><datalist id="ticket-categories">{categories.map(category=><option key={category} value={category}/>)}</datalist></label>
        <label>Classificação etária<ControlSelect name="ticketAgeRating" defaultValue={initial?.ticketAgeRating??""} className={field}><option value="">Não informada</option>{["Livre","10 anos","12 anos","14 anos","16 anos","18 anos"].map(a=><option key={a}>{a}</option>)}</ControlSelect></label>
        <label className="sm:col-span-2">Banner de divulgação{preview&&<img src={preview} alt="Prévia da divulgação" className="mt-2 max-h-72 w-full rounded-xl bg-app-surface-muted object-contain"/>}<ControlInput type="file" accept="image/jpeg,image/png,image/webp" className={field} onChange={e=>{const selected=e.target.files?.[0];if(!selected)return;if(selected.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(selected.type)){setError("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");e.target.value="";return;}void selectCover(selected);}}/><small>{initial?.published?"A imagem será atualizada ao confirmar a edição do evento publicado.":"Imagem opcional. O banner fica neste navegador até a publicação."}</small></label>
        {coverPending&&!file&&<p role="status" className="sm:col-span-2 text-sm text-app-ink-muted">Banner local indisponível neste navegador. Selecione novamente ou remova o banner pendente.</p>}{coverPending&&!initial?.published&&<div className="sm:col-span-2"><ControlButton type="button" className="min-h-11 rounded-xl border border-app-line px-4" onClick={async()=>{try{await removeLocalCover(coverKey);setFile(null);setPreview(initial?.image??"");setCoverPending(false);setUploaded(null);}catch{setError("Não foi possível remover o banner local.");}}}>Remover banner local</ControlButton></div>}{file&&<div className="sm:col-span-2"><ControlButton type="button" onClick={()=>setCropping(true)} className="min-h-11 rounded-xl border border-app-line px-4 font-semibold">Recortar banner</ControlButton></div>}
        <div className="space-y-1"><label htmlFor="ticket-event-date">Data de início</label><SchedulePicker topLayerCalendar id="ticket-event-date" name="dateOfEvent" label="Data de início do evento" compact required disabled={busy||!draft.ready} min={initial?.published?undefined:dateStringInTimeZone()} value={eventDate} onChange={value=>{setEventDate(value);draft.remember({dateOfEvent:value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/></div>
        <div className="space-y-1"><label htmlFor="ticket-event-time">Horário de início</label><TimePicker id="ticket-event-time" required name="timeOfEvent" value={eventTime} min={!initial?.published&&eventDate===dateStringInTimeZone()?localDateTimeValue(new Date()).slice(11,16):undefined} className="h-11 min-w-0 px-2" onValueChange={value=>{setEventTime(value);draft.remember({timeOfEvent:value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/></div>
        <div className="space-y-1 sm:col-span-2"><label htmlFor="ticket-event-end">Encerramento (opcional)</label><SchedulePicker topLayerCalendar id="ticket-event-end" name="endsAt" label="Encerramento do evento" withTime disabled={busy||!draft.ready} min={eventDate?(eventDate+(eventTime?"T"+eventTime:"")):undefined} value={endsAt} onChange={value=>{setEndsAt(value);draft.remember({endsAt:value,ticketDescription:description,ticketDescriptionRich:descriptionRich});}}/><small>Horários de Brasília.</small></div>
        <label className="sm:col-span-2">Local e endereço<ControlInput required name="addressOfEvent" defaultValue={initial?.addressOfEvent} className={field}/></label>
        <label>Cidade<ControlInput required name="city" defaultValue={initial?.city} className={field}/></label>
        <label>Estado<ControlSelect required name="state" defaultValue={initial?.state??""} className={field}><option value="">Selecione</option>{states.map(s=><option key={s}>{s}</option>)}</ControlSelect></label>
        <label className="sm:col-span-2">Link do Google Maps (opcional)<ControlInput type="url" name="locationUrl" defaultValue={initial?.locationUrl} className={field}/></label>
        <div className="sm:col-span-2"><ControlInput type="hidden" name="ticketDescription" value={description}/><RichTextEditor actionTarget="#ticket-purchase" id="ticket-description" label="Sobre o evento" disabled={busy||!draft.ready} value={descriptionRich} fallback={description} saveState={draft.message||undefined} placeholder="Descreva as atrações e o que o público pode esperar." onChange={(doc,text)=>{setDescription(text.slice(0,10000));setDescriptionRich(doc);draft.remember({ticketDescription:text.slice(0,10000),ticketDescriptionRich:doc});}}/></div>
      </fieldset>
      {!initial&&draftScope&&<p role="status" className="text-sm text-app-ink-muted">{draft.message||"O texto é salvo automaticamente na sua conta. O banner fica salvo neste navegador até publicar."}</p>}
      {cropping&&file&&<StudioImageCrop file={file} onClose={()=>setCropping(false)} onApply={async dataUrl=>{const blob=await (await fetch(dataUrl)).blob();await selectCover(new File([blob],"banner.jpg",{type:"image/jpeg"}));setCropping(false);}}/>}
      {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}{progress!==null&&<p role="status">Enviando banner: {progress}%</p>}
      <div className="studio-navigation"><Link href={initial?"/organizador/eventos/"+initial.id+"/ingressos":"/organizador/eventos/novo"} className="min-h-11 rounded-xl border border-app-line px-4 py-2 font-semibold">← Voltar</Link><span className="studio-navigation__progress">{initial?"":"1 de 5"}</span><ControlButton disabled={busy||!draft.ready} className="min-h-11 rounded-xl bg-app-brand px-5 py-3 font-semibold text-app-brand-fg disabled:opacity-50">{busy?"Salvando…":initial?"Salvar informações":"Continuar →"}</ControlButton></div>
    </form></div>
    {confirmationDialog}
  </section>;
}
