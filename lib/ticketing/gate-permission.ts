import type {ClientSession,Types} from "mongoose";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
export async function mayCheckIn(eventId:string|Types.ObjectId,scope:{organizationId:Types.ObjectId;userId:Types.ObjectId},session?:ClientSession) {
 const q=OrganizationMemberDB.findOne({organizationId:scope.organizationId,userId:scope.userId,active:true}).select("role");
 const member=await(session?q.session(session):q);
 if(!member)return false;
 if(member.role==="owner")return true;
 if(member.role!=="manager")return false;
 const grant=TicketGatePermissionDB.exists({eventId,organizationId:scope.organizationId,userId:scope.userId,active:true});
 return Boolean(await(session?grant.session(session):grant));
}
