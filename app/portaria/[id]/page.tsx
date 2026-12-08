import {Suspense} from "react";
import {notFound,redirect} from "next/navigation";
import {ticketValue} from "@/lib/ticketing/settings";
import {getOrganizerPageScope} from "@/lib/organizer-auth";
import {getTicketGatePageScope} from "@/lib/ticketing/gate-scope";
import EventDB from "@/models/EventDB";
import TicketGate from "@/components/organizer/ticket-gate";
import {PageSpinner} from "@/components/ui/page-spinner";
export const metadata={title:"Portaria | ConvitePlus",robots:{index:false,follow:false}};
async function Content({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[a-f0-9]{24}$/i.test(id)||await ticketValue("TICKETING_EXPERIMENTAL")!=="true")notFound();
 if(!await getOrganizerPageScope())redirect("/entrar?next="+encodeURIComponent("/portaria/"+id));
 const scope=await getTicketGatePageScope(id);if(!scope)notFound();
 const event=await EventDB.findOne({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}).select("eventName").lean();if(!event)notFound();
 return <main className="app-scope mx-auto max-w-lg space-y-4 p-4"><h1 className="text-2xl font-bold">Portaria · {event.eventName}</h1><p>Validação online, restrita a este evento.</p><TicketGate eventId={id}/></main>;
}
export default function Page(props:{params:Promise<{id:string}>}){return <Suspense fallback={<PageSpinner label="Carregando portaria"/>}><Content {...props}/></Suspense>;}
