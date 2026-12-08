import { ticketValue } from "@/lib/ticketing/settings";
import {Suspense} from "react";
import {notFound} from "next/navigation";
import {requireOrganizerPage} from "@/lib/organizer-page";
import {mayCheckIn} from "@/lib/ticketing/gate-permission";
import EventDB from "@/models/EventDB";
import TicketGate from "@/components/organizer/ticket-gate";
import {PageSpinner} from "@/components/ui/page-spinner";
async function Content({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||!/^[a-f0-9]{24}$/i.test(id))notFound();
 const scope=await requireOrganizerPage();
 if(!await mayCheckIn(id,scope))notFound();
 const event=await EventDB.findOne({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null}).select("eventName").lean();
 if(!event)notFound();
 return <main className="mx-auto max-w-lg space-y-4 p-4"><h1 className="text-2xl font-bold">Portaria · {event.eventName}</h1><p>Validação somente online, para este evento. Não compartilhe credenciais.</p><TicketGate eventId={id}/></main>;
}
export default function Page(props:{params:Promise<{id:string}>}){return <Suspense fallback={<PageSpinner label="Carregando portaria"/>}><Content {...props}/></Suspense>;}
