import {Suspense} from "react";
import {notFound,redirect} from "next/navigation";
import {ticketValue} from "@/lib/ticketing/settings";
import {getOrganizerPageScope} from "@/lib/organizer-auth";
import {getTicketGatePageScope} from "@/lib/ticketing/gate-scope";
import EventDB from "@/models/EventDB";
import TicketGate from "@/components/organizer/ticket-gate";
import {PageSpinner} from "@/components/ui/page-spinner";
import {AppPage} from "@/components/ui/app-surfaces";
import {PageHeader} from "@/components/ui/page-header";
import Link from "next/link";
export const metadata={title:"Portaria | ConvitePlus",robots:{index:false,follow:false}};
async function Content({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[a-f0-9]{24}$/i.test(id)||await ticketValue("TICKETING_EXPERIMENTAL")!=="true")notFound();
 if(!await getOrganizerPageScope())redirect("/entrar?next="+encodeURIComponent("/portaria/"+id));
 const scope=await getTicketGatePageScope(id);if(!scope)notFound();
 const event=await EventDB.findOne({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}).select("eventName").lean();if(!event)notFound();
 return <div className="app-scope min-h-dvh bg-app-canvas text-app-ink"><AppPage className="mx-auto max-w-6xl space-y-5 p-4 sm:p-7"><PageHeader eyebrow="Entrada do evento" title={event.eventName} description="Leia o código do ingresso e aguarde a confirmação antes de liberar a entrada." actions={<Link href="/organizador" className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-4 text-sm font-semibold">Sair da portaria</Link>}/><TicketGate eventId={id}/></AppPage></div>;
}
export default function Page(props:{params:Promise<{id:string}>}){return <Suspense fallback={<PageSpinner label="Carregando portaria"/>}><Content {...props}/></Suspense>;}
