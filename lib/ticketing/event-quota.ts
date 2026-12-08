import type {ClientSession,Types} from "mongoose";
import OrganizationDB from "@/models/OrganizationDB";
import EventDB from "@/models/EventDB";
import {EventPlanLimitError} from "@/lib/billing";
import {ticketValue} from "./settings";
export async function requireTicketEventCapacity(organizationId:Types.ObjectId,session:ClientSession){
 if(await ticketValue("TICKETING_EXPERIMENTAL")!=="true")throw new EventPlanLimitError("Novos eventos com ingressos estão indisponíveis.","EVENT_NOT_READY",403);
 const lock=await OrganizationDB.updateOne({_id:organizationId,active:true},{$inc:{eventQuotaGuard:1}},{session});
 if(lock.matchedCount!==1)throw new EventPlanLimitError("Organização indisponível.");
 const raw=Number((await ticketValue("TICKETING_MAX_EVENTS_PER_ORGANIZER"))||30);
 const limit=Number.isSafeInteger(raw)&&raw>=1&&raw<=1000?raw:0;
 if(await EventDB.countDocuments({organizationId,ticketingMode:true,archivedAt:null}).session(session)>=limit)throw new EventPlanLimitError("Limite de eventos com ingressos atingido.");
}
