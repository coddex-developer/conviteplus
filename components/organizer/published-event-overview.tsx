import Link from "next/link";
import { CalendarDays, MapPin, UsersRound, CircleCheck, Clock3, CircleHelp, CircleX, UserRoundPlus, MoreHorizontal, Eye, Pencil } from "lucide-react";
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
  const published=status==="published",archived=status==="archived";
  const labels={published:"Publicado",draft:"Rascunho",paused:"Despublicado",expired:"Cobertura encerrada",archived:"Arquivado"};
  const address=[event.addressOfEvent,event.city,event.state].filter(Boolean).join(", ");
  const actionBase="min-h-11 min-w-0 justify-center gap-1.5 px-2 text-xs sm:px-4 sm:text-sm";
  const editClass=buttonVariants({variant:"outline",className:actionBase+" rounded-xl cp-event-secondary"});
  const viewClass=buttonVariants({variant:"outline",className:actionBase+" rounded-xl cp-event-primary"});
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
      <div className={`grid min-w-0 items-center gap-x-3 gap-y-3 sm:gap-x-6 ${event.image?"grid-cols-[clamp(64px,25vw,108px)_minmax(0,1fr)] sm:grid-cols-[minmax(112px,160px)_minmax(0,1fr)]":"grid-cols-[minmax(0,1fr)]"}`}>
        {event.image&&<div role="img" aria-label="Capa do convite" className="aspect-square min-w-0 w-full rounded-xl border-2 border-white/85 bg-white/10 bg-contain bg-center bg-no-repeat shadow-md sm:row-span-2 sm:self-start sm:rounded-2xl" style={{backgroundImage:`url(${JSON.stringify(event.image)})`}}/>}
        <div className="min-w-0 space-y-1.5">
          <h1 id="event-title" className="min-w-0 font-heading text-[clamp(1rem,4.5vw,1.35rem)] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">{event.eventName}</h1>
          <p className="flex min-w-0 items-start gap-1.5 text-xs leading-snug cp-event-description sm:text-sm"><CalendarDays aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 sm:size-4"/><span className="min-w-0 [overflow-wrap:anywhere]">{[formatEventDate(event.dateOfEvent),event.timeOfEvent].filter(Boolean).join(" · ")}</span></p>
          {address&&<p className="flex min-w-0 items-start gap-1.5 text-xs leading-snug cp-event-description sm:text-sm"><MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 sm:size-4"/><span className="min-w-0 [overflow-wrap:anywhere]">{event.locationUrl?<a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a>:address}</span></p>}
          <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${published?"cp-event-published":"bg-white/20 text-white"}`}><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current"/>{labels[status]}</span>
        </div>
        <div data-event-hero-actions className={`col-span-full grid min-w-0 gap-1.5 sm:col-span-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2 ${archived?"grid-cols-1":"grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px]"}`}>
          {!archived&&<Link className={editClass} href={`${basePath}/editar`} aria-label="Editar evento"><Pencil aria-hidden="true" className="size-4 shrink-0"/><span>Editar<span className="hidden sm:inline"> evento</span></span></Link>}
          {published||archived?<Link className={viewClass} href={published&&publicInvitationHref?publicInvitationHref:`${basePath}/visualizar`} aria-label="Visualizar convite"><Eye aria-hidden="true" className="size-4 shrink-0"/><span>Visualizar<span className="hidden sm:inline"> convite</span></span></Link>:<PublicationToggle eventId={event._id} eventSummary={{eventName:event.eventName,image:event.image}} status={status} heroClassName={actionBase+" rounded-xl cp-event-secondary"}/>}

          {!archived&&<Button variant="outline" className="size-11 min-w-0 shrink-0 rounded-xl cp-event-secondary p-0" aria-label="Mais opções" onClick={onSettings}><MoreHorizontal aria-hidden="true" className="size-5"/></Button>}
        </div>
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
