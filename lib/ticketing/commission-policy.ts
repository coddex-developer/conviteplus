import type {ClientSession,Types} from "mongoose";
import OrganizationDB from "@/models/OrganizationDB";
import {ticketValue} from "@/lib/ticketing/settings";
import {validCommissionRule,type CommissionRule} from "./commission-rules";
export async function ticketCommissionRule(organizationId:Types.ObjectId|string,defaultBps:number,session?:ClientSession):Promise<CommissionRule>{
 const raw=await ticketValue("TICKETING_MP_MIN_FEE_CENTS");if(raw!==undefined&&raw!==""&&!/^\d{1,8}$/.test(raw))throw Error("INVALID_COMMISSION");
 const query=OrganizationDB.findOne({_id:organizationId,active:true}).select("ticketCommissionBps ticketMinimumFeeCents");const row=await(session?query.session(session):query).lean<{ticketCommissionBps?:number|null;ticketMinimumFeeCents?:number|null}>();
 if(!row)throw Error("INVALID_ORGANIZATION");
 const rule={bps:row.ticketCommissionBps??defaultBps,minimumPerPaidTicketCents:row.ticketMinimumFeeCents??Number(raw||0)};if(!validCommissionRule(rule))throw Error("INVALID_COMMISSION");return rule;
}
