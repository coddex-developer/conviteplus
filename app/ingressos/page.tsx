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
export const metadata:Metadata={title:"ConvitePlus · Eventos",robots:{index:false,follow:false}};
async function Content({searchParams}:{searchParams:Promise<{q?:string;city?:string;category?:string;date?:string}>}){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")notFound();
 await dbConnect();
 const params=await searchParams;const clean=(v:unknown)=>typeof v==="string"?v.trim().slice(0,80):"";const q=clean(params.q),city=clean(params.city),category=clean(params.category),date=/^\d{4}-\d{2}-\d{2}$/.test(clean(params.date))?clean(params.date):"";
 const escaped=q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const now=new Date();
 const configs=await EventTicketConfigDB.find({publicListing:true,enabled:true,cancelledAt:null,registrationClosesAt:{$gt:now}}).select("eventId").sort({_id:-1}).limit(200).lean();
 const events=await EventDB.find({_id:{$in:configs.map(c=>c.eventId)},ticketingMode:true,published:true,archivedAt:null,...(q?{$or:[{eventName:{$regex:escaped,$options:"i"}},{city:{$regex:escaped,$options:"i"}}]}:{}),...(city?{city:{$regex:city.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"),$options:"i"}}:{}),...(category?{ticketCategory:{$regex:category.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"),$options:"i"}}:{}),...(date?{dateOfEvent:date}:{})}).select("_id eventName city state dateOfEvent timeOfEvent ticketCategory organizationId billingGrant published rsvpDeadline").sort({dateOfEvent:1,_id:1}).limit(50).lean();
 const valid=await Promise.all(events.map(async event=>(!event.rsvpDeadline||event.rsvpDeadline>now)?event:null));
 return <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-7"><Link href="/">ConvitePlus</Link><h1 className="font-heading text-3xl font-bold">Encontre eventos</h1><p>Somente eventos que escolheram aparecer publicamente.</p><form className="flex flex-wrap gap-2" method="GET"><ControlInput name="q" defaultValue={q} maxLength={80} placeholder="Nome do evento ou cidade" aria-label="Pesquisar eventos" className="min-w-0 flex-1 rounded-xl border p-3"/><ControlInput name="city" defaultValue={city} maxLength={80} placeholder="Cidade" aria-label="Cidade" className="rounded-xl border p-3"/><ControlInput name="category" defaultValue={category} maxLength={80} placeholder="Categoria" aria-label="Categoria" className="rounded-xl border p-3"/><SchedulePicker key={date} id="public-event-date" name="date" defaultValue={date} label="Data do evento" compact className="min-w-40"/><ControlButton className="rounded-xl border px-4 font-semibold">Pesquisar</ControlButton><Link href="/ingressos" className="self-center underline">Limpar</Link></form><div className="grid gap-3 sm:grid-cols-2">{valid.filter(e=>e!==null).map(e=><Link key={String(e._id)} href={"/ingressos/"+String(e._id)} className="space-y-2 rounded-xl border p-4"><h2 className="font-semibold">{e.eventName}</h2><p>{e.city} · {e.state}</p>{e.ticketCategory&&<p className="text-xs">{e.ticketCategory}</p>}<p>{e.dateOfEvent} às {e.timeOfEvent}</p><span className="underline">Ver ingressos</span></Link>)}</div>{!valid.some(Boolean)&&<p>Nenhum evento encontrado.</p>}<p className="text-xs text-app-ink-muted">Até 50 resultados entre os eventos públicos recentes.</p></main>;
}
export default function Page(props:{searchParams:Promise<{q?:string;city?:string;category?:string;date?:string}>}){return <Suspense fallback={<PageSpinner label="Buscando eventos"/>}><Content {...props}/></Suspense>;}
