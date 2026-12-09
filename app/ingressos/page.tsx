import { ControlButton, ControlInput } from "@/components/ui/controls";
import { SchedulePicker } from "@/components/ui/schedule-picker";
import { ticketValue } from "@/lib/ticketing/settings";
import {Suspense} from "react";
import {notFound} from "next/navigation";
import Link from "next/link";
import type {Metadata} from "next";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import {PageSpinner} from "@/components/ui/page-spinner";
import {AppPage,AppSurface} from "@/components/ui/app-surfaces";
import {PageHeader} from "@/components/ui/page-header";
import {formatDateTimeInTimeZone,parseEventDateTime} from "@/lib/timezone";
export const metadata:Metadata={title:"ConvitePlus · Eventos",robots:{index:false,follow:false}};
async function Content({searchParams}:{searchParams:Promise<{q?:string;city?:string;category?:string;date?:string}>}){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")notFound();
 await dbConnect();
 const params=await searchParams;const clean=(v:unknown)=>typeof v==="string"?v.trim().slice(0,80):"";const q=clean(params.q),city=clean(params.city),category=clean(params.category),date=/^\d{4}-\d{2}-\d{2}$/.test(clean(params.date))?clean(params.date):"";
 const escaped=q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const now=new Date();
 const configs=await EventTicketConfigDB.find({publicListing:true,enabled:true,cancelledAt:null,publicationPausedAt:null,registrationClosesAt:{$gt:now}}).select("eventId").sort({_id:-1}).limit(200).lean();
 const events=await EventDB.find({_id:{$in:configs.map(c=>c.eventId)},ticketingMode:true,published:true,archivedAt:null,...(q?{$or:[{eventName:{$regex:escaped,$options:"i"}},{city:{$regex:escaped,$options:"i"}}]}:{}),...(city?{city:{$regex:city.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"),$options:"i"}}:{}),...(category?{ticketCategory:{$regex:category.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"),$options:"i"}}:{}),...(date?{dateOfEvent:date}:{})}).select("_id eventName city state dateOfEvent timeOfEvent ticketCategory organizationId billingGrant published rsvpDeadline").sort({dateOfEvent:1,_id:1}).limit(50).lean();
 const valid=events.filter(event=>!event.rsvpDeadline||event.rsvpDeadline>now);
 const filters=new URLSearchParams();for(const [key,value]of Object.entries({q,city,category,date}))if(value)filters.set(key,value);
 const returnTo="/ingressos"+(filters.size?"?"+filters.toString():"");
 return <div className="app-scope min-h-dvh bg-app-canvas text-app-ink"><AppPage className="mx-auto max-w-6xl space-y-6 p-4 sm:p-7">
  <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">← Início</Link>
  <PageHeader title="Encontre eventos" description="Explore os eventos que escolheram aparecer nesta lista e confira as inscrições disponíveis." actions={<Link href="/convidado/ingressos" className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-4 text-sm font-semibold">Meus ingressos</Link>}/>
  <AppSurface as="form" method="GET" className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end">
   <label className="min-w-0 space-y-1.5 text-sm font-medium"><span>Evento ou cidade</span><ControlInput name="q" defaultValue={q} maxLength={80} placeholder="O que você procura?" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3"/></label>
   <label className="min-w-0 space-y-1.5 text-sm font-medium"><span>Cidade</span><ControlInput name="city" defaultValue={city} maxLength={80} placeholder="Todas as cidades" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3"/></label>
   <label className="min-w-0 space-y-1.5 text-sm font-medium"><span>Categoria</span><ControlInput name="category" defaultValue={category} maxLength={80} placeholder="Todas as categorias" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3"/></label>
   <SchedulePicker key={date} id="public-event-date" name="date" defaultValue={date} label="Data do evento" compact className="min-w-0"/>
   <ControlButton className="min-h-11 rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg">Pesquisar</ControlButton>
  </AppSurface>
  <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><p>{valid.length} evento(s) encontrado(s)</p>{filters.size>0&&<Link href="/ingressos" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Limpar filtros</Link>}</div>
  {valid.length>0?<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{valid.map(event=>{const start=parseEventDateTime(event.dateOfEvent,event.timeOfEvent);return <AppSurface key={String(event._id)} as="article" className="flex min-w-0 flex-col gap-3 p-5"><p className="text-xs font-semibold text-app-brand-ink">{event.ticketCategory||"Evento"}</p><h2 className="break-words font-heading text-xl font-semibold">{event.eventName}</h2><p className="text-sm text-app-ink-muted">{event.city} · {event.state}</p><p className="text-sm">{start?formatDateTimeInTimeZone(start):"Data a confirmar"}</p><Link href={"/ingressos/"+String(event._id)+"?returnTo="+encodeURIComponent(returnTo)} className="mt-auto inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Ver ingressos<span className="sr-only"> para {event.eventName}</span> →</Link></AppSurface>;})}</div>:<AppSurface className="space-y-3 p-6 text-center"><h2 className="font-semibold">Nenhum evento encontrado</h2><p className="text-sm text-app-ink-muted">Tente outra cidade, mude a data ou remova os filtros.</p><Link href="/ingressos" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Ver todos os eventos públicos</Link></AppSurface>}
  <p className="text-xs text-app-ink-muted">Até 50 resultados entre os eventos públicos recentes. Os convites recebidos por link ficam na sua área de convites.</p>
 </AppPage></div>;
}
export default function Page(props:{searchParams:Promise<{q?:string;city?:string;category?:string;date?:string}>}){return <Suspense fallback={<PageSpinner label="Buscando eventos"/>}><Content {...props}/></Suspense>;}
