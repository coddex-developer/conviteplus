import type {ClientSession,Types} from "mongoose";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
export async function mayCheckIn(eventId:string|Types.ObjectId,scope:{organizationId:Types.ObjectId;userId:Types.ObjectId},session?:ClientSession) {
 const q=OrganizationMemberDB.findOne({organizationId:scope.organizationId,userId:scope.userId}).select("role active");
 const member=await(session?q.session(session):q);
 if(member&&member.active!==true)return false;
 if(member?.role==="owner")return true;
 if(member&&member.role!=="manager")return false;
 const grant=TicketGatePermissionDB.exists({eventId,organizationId:scope.organizationId,userId:scope.userId,active:true,$or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}],...(!member?{standalone:true}:{})});
 if(!await(session?grant.session(session):grant))return false;
 if(member)return true;
 const user=UserDB.exists({_id:scope.userId,role:"organizer",active:true,emailVerifiedAt:{$type:"date"}});
 return Boolean(await(session?user.session(session):user));
}
