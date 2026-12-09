import type {NextRequest} from "next/server";
import {getOrganizerScope,getOrganizerPageScope} from "@/lib/organizer-auth";
import {mayCheckIn} from "./gate-permission";
import EventDB from "@/models/EventDB";
import OrganizationDB from "@/models/OrganizationDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
type Scope=NonNullable<Awaited<ReturnType<typeof getOrganizerScope>>>;
async function eventScope(eventId:string,identity:Scope|null){
 if(!identity||!/^[a-f0-9]{24}$/i.test(eventId))return null;
 const event=await EventDB.findOne({_id:eventId,ticketingMode:true,archivedAt:null}).select("organizationId").lean();
 if(!event?.organizationId||!await OrganizationDB.exists({_id:event.organizationId,active:true}))return null;
 const scope={organizationId:event.organizationId,userId:identity.userId};
 if(String(identity.organizationId)!==String(scope.organizationId)&&!await TicketGatePermissionDB.exists({eventId,organizationId:scope.organizationId,userId:scope.userId,active:true,standalone:true,$or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}]}))return null;
 return await mayCheckIn(eventId,scope)?scope:null;
}
export async function getTicketGateScope(request:NextRequest,eventId:string){return eventScope(eventId,await getOrganizerScope(request));}
export async function getTicketGatePageScope(eventId:string){return eventScope(eventId,await getOrganizerPageScope());}
