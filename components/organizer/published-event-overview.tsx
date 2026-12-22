"use client";
import { invitationMessage } from "@/lib/invitation-share";
import { copyTextToClipboard } from "@/lib/clipboard";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, MapPin, UsersRound, CircleCheck, Clock3, CircleHelp, CircleX, UserRoundPlus, MoreHorizontal, Eye, Pencil, Link2, Check } from "lucide-react";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatEventDate } from "@/lib/date-format";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";
import type { EventDetails } from "@/lib/event-management-types";
import { EventOverviewNavigation } from "@/features/events/ui/event-hub";
import { PublicationToggle } from "@/components/organizer/publication-toggle";

type Props = {
  details: EventDetails;
  status?: EffectivePublicationStatus;
  nextSteps?: ReactNode;
  basePath:string;
  publicInvitationHref?:string;
  onSettings:()=>void;
  children?:ReactNode;
};

export function PublishedEventOverview({details:{event,stats},basePath,onSettings,publicInvitationHref,status="published",nextSteps,children}:Props) {
  const router=useRouter();
  const [now,setNow]=useState(()=>Date.now());
  const [copied,setCopied]=useState(false);
  const expires=event.billingGrant?.kind==="package"&&event.billingGrant.validUntil?new Date(event.billingGrant.validUntil).getTime():null;
  const deadlineReached=status==="published"&&expires!==null&&expires<=now;
  const effectiveStatus=deadlineReached?"expired":status;
  const published=effectiveStatus==="published",archived=effectiveStatus==="archived";
  useEffect(()=>{if(status!=="published"||expires===null)return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[status,expires]);
  useEffect(()=>{if(deadlineReached)router.refresh();},[deadlineReached,router]);
  useEffect(()=>{if(!copied)return;const timer=window.setTimeout(()=>setCopied(false),1800);return()=>window.clearTimeout(timer);},[copied]);
  const remaining=expires===null?0:Math.max(0,Math.ceil((expires-now)/60000));
  async function copyLink(){
    if(!published||!publicInvitationHref||(expires!==null&&expires<=Date.now()))return;
    const url = new URL(publicInvitationHref, window.location.origin).href;
    if (!await copyTextToClipboard(invitationMessage(url))) {
      toast.error("Não foi possível copiar o link. Confira as permissões do navegador.");
      return;
    }
    setCopied(true);
    toast.success("Mensagem e link copiados");
  }
  const labels={published:"Ativo",draft:"Rascunho",paused:"Pausado",expired:"Expirado",archived:"Arquivado"};
  const address=[event.addressOfEvent,event.city,event.state].filter(Boolean).join(", ");
  const actionBase="min-h-11 min-w-0 justify-center gap-1.5 px-2 text-xs sm:px-4 sm:text-sm";
  const editClass=buttonVariants({variant:"outline",className:actionBase+" rounded-xl "+(published?"cp-event-primary":"cp-event-secondary")});
  const iconClass="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  const metrics=[
    {label:"Convidados",value:stats.total,icon:UsersRound,tone:"bg-app-brand-soft text-app-brand-ink"},
    {label:"Confirmados",value:stats.confirmed,icon:CircleCheck,tone:"bg-app-success-soft text-app-success-ink"},
    {label:"Recusaram",value:stats.declined,icon:CircleX,tone:"bg-app-danger-soft text-app-danger-ink"},
    {label:"Acompanhantes",value:stats.confirmedCompanions??0,icon:UserRoundPlus,tone:"bg-app-accent-soft text-app-accent-ink"},
    {label:"Aguardando",value:stats.pending,icon:Clock3,tone:"bg-app-warning-soft text-app-warning-ink"},
    {label:"Talvez",value:stats.maybe,icon:CircleHelp,tone:"bg-app-accent-soft text-app-accent-ink"},
    {label:"Total de pessoas confirmadas",value:stats.confirmedPeople,icon:UsersRound,tone:"bg-app-brand-soft text-app-brand-ink"},
  ];
  return <div className="min-w-0 w-full max-w-full space-y-3 text-app-ink sm:space-y-4" data-rsvp-overview>
    <section aria-labelledby="event-title" data-event-hero className="relative isolate min-w-0 w-full overflow-hidden rounded-[1.35rem] border cp-event-hero p-3.5 text-white sm:min-h-60 sm:p-7 lg:p-8">
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="eventWave" x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--app-event-art-light)" stopOpacity=".04"/><stop offset="1" stopColor="var(--app-event-art-accent)" stopOpacity=".48"/></linearGradient></defs>
        <path d="M580 0 C760 140 830 -80 1000 50 V300 H680 C920 170 650 150 580 0Z" fill="url(#eventWave)"/>
        <path d="M760 0 C650 120 1050 100 850 300 H1000 V0Z" fill="var(--app-event-art-fill)" opacity=".18"/>
        <path d="M580 0 C740 18 850 170 1000 35" stroke="var(--app-event-art-accent)" strokeWidth="2" opacity=".55" fill="none"/>
      </svg>
      <div className="mb-1 flex justify-end gap-1" role="group" aria-label="Ações rápidas do convite">
        <Link className={iconClass} href={published&&publicInvitationHref?publicInvitationHref:`${basePath}/visualizar`} target={published&&publicInvitationHref?"_blank":undefined} rel={published&&publicInvitationHref?"noopener noreferrer":undefined} title="Visualizar convite" aria-label="Visualizar convite"><Eye aria-hidden="true" className="size-5"/></Link>
        {published&&publicInvitationHref&&<Button type="button" variant="ghost" className={iconClass+" p-0"} title={copied?"Link copiado":"Copiar link do convite"} aria-label={copied?"Link copiado":"Copiar link do convite"} onClick={()=>void copyLink()}>{copied?<Check aria-hidden="true" className="size-5"/>:<Link2 aria-hidden="true" className="size-5"/>}</Button>}
        <Button id="event-overview-actions" type="button" variant="ghost" className={iconClass+" p-0"} title="Ajustes" aria-label="Mais opções" aria-haspopup="dialog" onClick={onSettings}><MoreHorizontal aria-hidden="true" className="size-5"/></Button>
      </div>
      <div className={`grid min-w-0 items-center gap-x-3 gap-y-3 sm:gap-x-6 ${event.image?"grid-cols-[clamp(64px,25vw,108px)_minmax(0,1fr)] sm:grid-cols-[minmax(112px,160px)_minmax(0,1fr)]":"grid-cols-[minmax(0,1fr)]"}`}>
        {event.image&&<div role="img" aria-label="Capa do convite" className="aspect-square min-w-0 w-full rounded-xl border-2 border-white/85 bg-white/10 bg-contain bg-center bg-no-repeat shadow-md sm:row-span-2 sm:self-start sm:rounded-2xl" style={{backgroundImage:`url(${JSON.stringify(event.image)})`}}/>}
        <div className="min-w-0 space-y-1.5">
          <h1 id="event-title" className="min-w-0 font-heading text-[clamp(1rem,4.5vw,1.35rem)] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">{event.eventName}</h1>
          <p className="flex min-w-0 items-start gap-1.5 text-xs leading-snug cp-event-description sm:text-sm"><CalendarDays aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 sm:size-4"/><span className="min-w-0 [overflow-wrap:anywhere]">{[formatEventDate(event.dateOfEvent),event.timeOfEvent].filter(Boolean).join(" · ")}</span></p>
          {address&&<p className="flex min-w-0 items-start gap-1.5 text-xs leading-snug cp-event-description sm:text-sm"><MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 sm:size-4"/><span className="min-w-0 [overflow-wrap:anywhere]">{event.locationUrl?<a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a>:address}</span></p>}
          <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${published?"cp-event-published":"bg-white/20 text-white"}`}><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current"/>{labels[effectiveStatus]}</span>
          {published&&expires!==null&&<p className="flex min-w-0 items-center gap-1.5 text-xs cp-event-description"><Clock3 aria-hidden="true" className="size-3.5 shrink-0"/><span title={new Date(expires).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}>Expira em {Math.floor(remaining/1440)}d {Math.floor(remaining%1440/60)}h {remaining%60}min</span></p>}
        </div>
        {!archived&&<div data-event-hero-actions className="col-span-full grid min-w-0 grid-cols-2 gap-2 sm:col-span-1 sm:max-w-md">
          <Link className={editClass} href={`${basePath}/editar`} aria-label="Editar evento"><Pencil aria-hidden="true" className="size-4 shrink-0"/>Editar</Link>
          <PublicationToggle eventId={event._id} status={effectiveStatus} heroClassName={actionBase+" rounded-xl "+(published?"cp-event-secondary":"cp-event-primary")}/>
        </div>}
      </div>
    </section>
    <EventOverviewNavigation/>
    {!published&&!archived&&nextSteps&&<details className="min-w-0 rounded-app-xl border border-app-line bg-app-surface p-3"><summary className="cursor-pointer py-2 text-sm font-semibold">Preparação do evento</summary>{nextSteps}</details>}
    <section aria-labelledby="attendance-heading" className="min-w-0" data-event-metrics>
      <h2 id="attendance-heading" className="sr-only">Confirmações</h2>
      <dl className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        {metrics.map(({label,value,icon:Icon,tone},i)=><div key={label} className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 rounded-xl border border-app-line bg-app-surface p-2.5 shadow-app-sm sm:gap-x-3 sm:p-4 ${i===6?"col-span-2 xl:col-span-2":""}`}>
          <span aria-hidden="true" className={`row-span-2 grid size-8 shrink-0 place-items-center rounded-full sm:size-11 ${tone}`}><Icon className="size-4 sm:size-5"/></span>
          <dt className="col-start-2 row-start-2 min-w-0 text-[11px] leading-tight text-app-ink-muted [overflow-wrap:anywhere] sm:text-sm">{label}</dt>
          <dd className="col-start-2 row-start-1 min-w-0 font-heading text-xl font-bold leading-tight tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{value}</dd>
        </div>)}
      </dl>
    </section>
    {children}
  </div>;
}
