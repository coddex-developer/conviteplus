import { ticketValue } from "@/lib/ticketing/settings";
import {Suspense} from "react";
import {notFound} from "next/navigation";
import {requireOrganizerPage} from "@/lib/organizer-page";
import {mayCheckIn} from "@/lib/ticketing/gate-permission";
import EventDB from "@/models/EventDB";
import TicketGate from "@/components/organizer/ticket-gate";
import {PageSpinner} from "@/components/ui/page-spinner";
import {AppPage} from "@/components/ui/app-surfaces";
import {PageHeader} from "@/components/ui/page-header";
import Link from "next/link";
async function Content({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||!/^[a-f0-9]{24}$/i.test(id))notFound();
 const scope=await requireOrganizerPage();
 if(!await mayCheckIn(id,scope))notFound();
 const event=await EventDB.findOne({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}).select("eventName").lean();
 if(!event)notFound();
 return <AppPage className="mx-auto max-w-6xl space-y-5"><PageHeader eyebrow="Entrada do evento" title={event.eventName} description="Leia o código do ingresso e aguarde a confirmação antes de liberar a entrada." actions={<Link href={"/organizador/eventos/"+id} className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-4 text-sm font-semibold">Voltar ao evento</Link>}/><TicketGate eventId={id}/></AppPage>;
}
export default function Page(props:{params:Promise<{id:string}>}){return <Suspense fallback={<PageSpinner label="Carregando portaria"/>}><Content {...props}/></Suspense>;}
