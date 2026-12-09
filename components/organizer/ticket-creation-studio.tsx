"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import {RichTextEditor} from "@/components/ui/rich-text/rich-text-editor";
import {type RichDocument,validateRichDocument} from "@/lib/rich-text/document";
import { readLocalCover,pendingCoverKey,uploadTicketCover,removeLocalCover } from "@/lib/studio-local-cover";
import { SchedulePicker } from "@/components/ui/schedule-picker";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TicketLotManagement, {type TicketLotRow} from "@/components/organizer/ticket-lot-management";
import TicketPurchasePanel from "@/components/guest/ticket-purchase-panel";
import TicketEventSummary, { type TicketEventSummaryData } from "@/components/guest/ticket-event-summary";
import { checkTicketDraft } from "@/lib/ticketing/creation-rules";
import { localDateTimeValue } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";
type Config = {capacity:number;maxPerBuyer?:number;registrationClosesAt:string;updatedAt:string;organizerDisplayName?:string;publicRules?:string;publicRulesRich?:unknown;reviewedAt?:string;reviewVersion?:number};
type Lot = TicketLotRow;
const field="mt-1 block w-full rounded-xl border border-app-line bg-app-surface p-3";
const btn="min-h-11 rounded-xl border border-app-line px-4 py-2 font-semibold disabled:opacity-50";
const primary=btn+" bg-app-brand text-app-brand-fg";
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const errors:Record<string,string>={INVALID_CONFIG:"Configure a capacidade e o prazo de vendas.",NO_LOTS:"Adicione ao menos um ingresso.",INVALID_LOT:"Confira os períodos e horários dos lotes.",CAPACITY_EXCEEDED:"Os lotes excedem a capacidade total.",SELLER_NOT_READY:"Conecte o Mercado Pago para vender ingressos pagos.",REVIEW_CHANGED:"Os dados mudaram. Revise novamente.",RSVP_CONFLICT:"Este evento possui confirmações tradicionais.",INVALID_REVIEW:"Preencha o organizador, as regras e confirme a revisão."};
export default function TicketCreationStudio({eventId,event,paidReady,feeBps,minimumFeeCents=0,activationEnabled,localCoverPending=false,mode="test"}:{eventId:string;event:TicketEventSummaryData;paidReady:boolean;feeBps:number|null;minimumFeeCents?:number;activationEnabled:boolean;localCoverPending?:boolean;mode?:"test"|"production"}){
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const router=useRouter(),base="/api/organizador/eventos/"+encodeURIComponent(eventId);
  const [step,setStep]=useState(2),[furthest,setFurthest]=useState(2),[config,setConfig]=useState<Config|null>(null),[lots,setLots]=useState<Lot[]>([]);
  const [maxPerBuyer,setMaxPerBuyer]=useState("10"),[capacity,setCapacity]=useState("100"),[deadline,setDeadline]=useState(event.endsAt?localDateTimeValue(event.endsAt):event.dateOfEvent+"T"+event.timeOfEvent);
  const [organizer,setOrganizer]=useState(""),[rules,setRules]=useState(""),[accepted,setAccepted]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [rulesRich,setRulesRich]=useState<RichDocument|undefined>();
  const [lotBusy,setLotBusy]=useState(false),[localImage,setLocalImage]=useState(""),[uploadProgress,setUploadProgress]=useState<number|null>(null);
  useEffect(()=>{let live=true;if(localCoverPending)void readLocalCover(pendingCoverKey(eventId)).then(cover=>{if(live)setLocalImage(cover?.dataUrl??"");}).catch(()=>{});return()=>{live=false;};},[eventId,localCoverPending]);
  const lock=useRef(false),stepperRef=useRef<HTMLOListElement>(null);
  function goTo(value:number){if(value===3)setConfig(current=>current?{...current,reviewedAt:undefined,reviewVersion:0}:current);setStep(value);setFurthest(current=>Math.max(current,value));setMessage("");setAccepted(false);window.scrollTo({top:0,behavior:"instant"});}
  useEffect(()=>{stepperRef.current?.querySelector<HTMLElement>('[aria-current="step"]')?.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"});},[step]);
  async function read(){const [a,b]=await Promise.all([fetch(base+"/tickets",{cache:"no-store"}),fetch(base+"/ticket-lots",{cache:"no-store"})]);if(!a.ok||!b.ok)throw Error("Não foi possível carregar os ingressos.");const [c,l]=await Promise.all([a.json(),b.json()]);return {config:c.config as Config|null,lots:l.lots as Lot[]};}
  useEffect(()=>{let active=true;void Promise.all([fetch(base+"/tickets",{cache:"no-store"}),fetch(base+"/ticket-lots",{cache:"no-store"})]).then(async([a,b])=>{if(!a.ok||!b.ok)throw Error();const [c,l]=await Promise.all([a.json(),b.json()]);if(!active)return;const saved=c.config as Config|null;setConfig(saved);setLots(l.lots);if(saved){setCapacity(String(saved.capacity));setMaxPerBuyer(String(saved.maxPerBuyer??10));setDeadline(localDateTimeValue(saved.registrationClosesAt));setOrganizer(saved.organizerDisplayName??"");setRules(saved.publicRules??"");setRulesRich(validateRichDocument(saved.publicRulesRich)??undefined);setFurthest(l.lots.length?4:3);if(saved.reviewedAt&&saved.reviewVersion===1){setStep(5);setFurthest(5);}}setReady(true);}).catch(()=>{if(active)setMessage("Não foi possível recuperar o rascunho.");});return()=>{active=false;};},[base]);
  const paid=lots.some(l=>l.status!=="closed"&&l.priceCents>0),reviewed=Boolean(config?.reviewedAt&&config.reviewVersion===1);
  const capacityChanged=!config||String(config.capacity)!==capacity||String(config.maxPerBuyer??10)!==maxPerBuyer||localDateTimeValue(config.registrationClosesAt)!==deadline;
  async function run(action:"capacity"|"next"|"review"|"enable"){
    if(lock.current||lotBusy||!ready)return;lock.current=true;setBusy(true);setMessage("");
    try{
      if(action==="capacity"){const end=parseEventDateTime(deadline.slice(0,10),deadline.slice(11,16));if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(deadline)||!end||!Number.isSafeInteger(Number(capacity))||Number(capacity)<1||Number(capacity)>100000||!Number.isSafeInteger(Number(maxPerBuyer))||Number(maxPerBuyer)<1||Number(maxPerBuyer)>10||end<=new Date())throw Error(errors.INVALID_CONFIG);const r=await fetch(base+"/tickets",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({capacity:Number(capacity),maxPerBuyer:Number(maxPerBuyer),registrationClosesAt:end.toISOString()})});if(!r.ok)throw Error("Confira a capacidade e os períodos dos lotes existentes.");const saved=await r.json();setConfig(saved.config);goTo(3);return;}
      if(action==="next"){if(capacityChanged||!config)throw Error("Salve a capacidade e o prazo antes de continuar.");const issue=checkTicketDraft(config.capacity,config.registrationClosesAt,lots);if(issue)throw Error(errors[issue]??issue);const response=await fetch(base+"/tickets",{cache:"no-store"});if(!response.ok)throw Error("Não foi possível validar os ingressos.");const current=await response.json();if(!current.config)throw Error(errors.INVALID_CONFIG);setConfig(current.config);goTo(4);return;}
      const latest=await read();setConfig(latest.config);setLots(latest.lots);
      if(action==="enable"){if(!activationEnabled||!latest.config?.reviewedAt||latest.config.reviewVersion!==1)throw Error("Finalize a publicação e a revisão.");const image=localCoverPending?await uploadTicketCover(pendingCoverKey(eventId),setUploadProgress):undefined;const r=await fetch(base+"/tickets",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"enable",...(image?{image}:{})})});if(!r.ok)throw Error("Não foi possível abrir as inscrições. Confira a revisão e os recebimentos.");if(image)await removeLocalCover(pendingCoverKey(eventId)).catch(()=>{});router.refresh();return;}
      const issue=latest.config?checkTicketDraft(latest.config.capacity,latest.config.registrationClosesAt,latest.lots):"INVALID_CONFIG";if(issue)throw Error(errors[issue]??issue);
      if(!accepted||!latest.config||organizer.trim().length<2||rules.trim().length<10)throw Error(errors.INVALID_REVIEW);
      if(latest.lots.some(l=>l.status!=="closed"&&l.priceCents>0)&&!paidReady)throw Error(errors.SELLER_NOT_READY);
      if(config?.updatedAt!==latest.config.updatedAt){setAccepted(false);throw Error(errors.REVIEW_CHANGED);}
      const response=await fetch(base+"/ticket-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accepted:true,version:1,organizerDisplayName:organizer,publicRules:rules,...(rulesRich?{publicRulesRich:rulesRich}:{}),configUpdatedAt:latest.config.updatedAt})});
      const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(errors[result.code]??"Não foi possível concluir a revisão.");
      const saved=await read();setConfig(saved.config);setLots(saved.lots);goTo(5);setMessage("Revisão confirmada. Agora você pode publicar.");
    }catch(e){setMessage(e instanceof Error?e.message:"Operação indisponível.");}finally{lock.current=false;setBusy(false);setUploadProgress(null);}
  }
  return <section className="studio-shell ticket-studio-shell">
    <ol ref={stepperRef} className="studio-stepper ticket-studio-stepper" aria-label="Etapas de criação de ingressos">
      {["Informações","Ingressos","Lotes","Revisão","Publicação"].map((label,i)=>{const n=i+1,current=step===n,completed=n<furthest&&!current;return <li key={label}><ControlButton type="button" aria-current={current?"step":undefined} disabled={!ready||busy||lotBusy||n>furthest||(n>2&&capacityChanged)||(n===5&&!reviewed)} className={current?"is-current":completed?"is-complete":""} onClick={()=>{if(n===1){router.push("/organizador/eventos/"+eventId+"/editar");return;}if(n===4){void run("next");return;}goTo(n);}}><span className="studio-stepper__number">{completed?"✓":n}</span><span>{label}</span></ControlButton></li>;})}
    </ol>
    <div className="studio-workspace space-y-4">
    {step===2&&<div className="studio-panel">
      <div className="studio-heading"><p>Etapa 2 de 5 · Ingressos</p><h1>Configure os ingressos</h1><span>Defina a capacidade geral e as regras de venda. Na próxima etapa você poderá criar seus lotes gratuitos, pagos e cortesias.</span></div>
      <div className="grid gap-3 sm:grid-cols-2"><label>Capacidade total<ControlInput type="number" min={1} max={100000} value={capacity} onChange={e=>setCapacity(e.target.value)} className={field}/></label><label>Limite total por comprador<ControlInput type="number" min={1} max={10} value={maxPerBuyer} onChange={e=>setMaxPerBuyer(e.target.value)} className={field}/></label><div className="space-y-1 sm:col-span-2"><label htmlFor="ticket-deadline">Encerramento geral das vendas</label><SchedulePicker topLayerCalendar id="ticket-deadline" label="Encerramento geral das vendas" required withTime disabled={busy||!ready} value={deadline} onChange={setDeadline} min={localDateTimeValue(new Date().toISOString()).slice(0,10)} max={event.endsAt?localDateTimeValue(event.endsAt):undefined}/><p className="text-xs text-app-ink-muted">Horário de Brasília.</p></div></div>
      <div className="rounded-xl bg-app-brand-soft p-4 text-sm">Os lotes terão seus próprios preços, quantidades e períodos, respeitando as regras gerais do evento.</div>
      <div className="studio-navigation"><Link className={btn} href={"/organizador/eventos/"+eventId+"/editar"}>← Voltar</Link><span className="studio-navigation__progress">2 de 5</span><ControlButton type="button" disabled={!ready||busy} className={primary} onClick={()=>capacityChanged?void run("capacity"):goTo(3)}>{busy?"Salvando…":"Continuar →"}</ControlButton></div>
    </div>}
    {step===3&&<div className="studio-panel">
      <div className="studio-heading"><p>Etapa 3 de 5 · Lotes</p><h1>Organize os lotes de ingressos</h1><span>Crie e gerencie cada oferta do evento. Os lotes são salvos individualmente no seu rascunho.</span></div>
      <TicketLotManagement eventId={eventId} eventCapacity={config?.capacity} registrationClosesAt={config?.registrationClosesAt} initialLots={lots} onLotsChange={setLots} onBusyChange={setLotBusy}/>
      <div className="studio-navigation"><ControlButton className={btn} type="button" disabled={busy||lotBusy} onClick={()=>goTo(2)}>← Voltar</ControlButton><span className="studio-navigation__progress">3 de 5</span><ControlButton className={primary} type="button" disabled={!ready||busy||lotBusy||capacityChanged} onClick={()=>void run("next")}>{busy?"Validando…":"Continuar →"}</ControlButton></div>
    </div>}
    {step===4&&
    <div className="studio-panel"><div className="studio-heading"><p>Etapa 4 de 5 · Revisão</p><h1>Revise seu evento</h1><span>Confira a página pública e as condições dos ingressos antes de publicar.</span></div><label>Nome público do organizador<ControlInput disabled={reviewed} className={field} maxLength={100} value={organizer} onChange={e=>{setOrganizer(e.target.value);setAccepted(false);}}/></label><RichTextEditor actionTarget="#ticket-purchase" id="ticket-public-rules" label="Informações e regras" disabled={reviewed||busy} value={rulesRich} fallback={rules} onChange={(doc,text)=>{setRulesRich(doc);setRules(text);setAccepted(false);}} placeholder="Horários, condições de entrada, atendimento e cancelamento."/>
    {paid&&<div className="space-y-2 rounded-xl border border-app-line p-4"><h3 className="font-semibold">Recebimentos</h3><p>{paidReady?"Mercado Pago conectado":"Conecte sua conta Mercado Pago."}</p>{feeBps!==null&&<p>Comissão{mode==="test"?" de teste":""}: {feeBps/100}%.{minimumFeeCents>0?` Mínimo de ${money(minimumFeeCents)} por ingresso pago, limitado ao valor da venda.`:""}</p>}<Link href="/organizador/ingressos/recebimentos" target="_blank" rel="noopener noreferrer" className="underline">Configurar recebimentos</Link><ControlButton className="block underline" onClick={()=>router.refresh()}>Atualizar conexão</ControlButton><p className="text-xs">{mode==="test"?"Ambiente de teste; sem dinheiro real.":"Pagamento real e divisão pelo Mercado Pago."}</p></div>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)]"><TicketEventSummary preview event={{...event,image:localImage||event.image,organizerDisplayName:organizer,publicRules:rules,publicRulesRich:rulesRich}}/><TicketPurchasePanel preview eventId={eventId} lots={lots.filter(l=>l.status!=="closed").map(l=>({id:l._id,name:l.name,description:l.description,descriptionRich:l.descriptionRich,priceCents:l.priceCents,available:l.capacity,maxQuantity:Math.min(10,l.capacity),entryClosesAt:l.entryClosesAt?new Date(l.entryClosesAt).toISOString():null}))} authenticated={false} coupons={false} open mode={mode}/></div>
    {!reviewed&&<label className="flex gap-2"><ControlInput type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>Revisei as informações, preços e horários e estou ciente das regras de publicação e dos direitos dos compradores.</span></label>}
    <div className="studio-navigation"><ControlButton className={btn} type="button" disabled={busy} onClick={()=>goTo(3)}>← Voltar</ControlButton><span className="studio-navigation__progress">4 de 5</span><ControlButton disabled={!ready||busy||(!reviewed&&(!accepted||paid&&!paidReady))} type="button" className={primary} onClick={()=>reviewed?goTo(5):void run("review")}>{busy?"Salvando…":"Continuar →"}</ControlButton></div></div>}
    {step===5&&<div className="studio-panel">
      <div className="studio-heading"><p>Etapa 5 de 5 · Publicação</p><h1>Seu evento está pronto?</h1><span>Finalize quando estiver pronto para abrir as inscrições.</span></div>
      <div className="rounded-xl border border-app-line p-4"><p className="font-semibold">{reviewed?"Revisão registrada ✓":"Revisão pendente"}</p>{localCoverPending&&<p className="text-sm">{localImage?"Banner local: será enviado ao publicar.":"Banner local indisponível. Volte às informações para selecionar novamente."}</p>}{uploadProgress!==null&&<p role="status">Enviando banner: {uploadProgress}%</p>}<p className="text-sm text-app-ink-muted">Não consome créditos nem exige assinatura.</p>{!activationEnabled&&<p className="text-sm">A abertura de inscrições está bloqueada nas configurações de segurança.</p>}</div>
      <div className="studio-navigation"><ControlButton type="button" className={btn} disabled={busy} onClick={()=>goTo(4)}>← Voltar</ControlButton><span className="studio-navigation__progress">5 de 5</span><ControlButton type="button" className={primary} disabled={!activationEnabled||busy||!reviewed||(localCoverPending&&!localImage)} onClick={async()=>{if(await confirmAction("Publicar gratuitamente e abrir inscrições?",{title:"Publicar evento?",confirmLabel:"Publicar",destructive:false}))void run("enable");}}>{busy?"Publicando…":"Publicar evento"}</ControlButton></div>
    </div>}
    {message&&<p role="status" className="rounded-xl border border-app-line p-3 text-sm">{message}</p>}
    </div>
    {confirmationDialog}
  </section>;
}
