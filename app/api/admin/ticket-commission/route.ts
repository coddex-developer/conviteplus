import { withApiContract } from "@/shared/http/contract";
import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {getAdminSession, getFreshAdminSession } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import {recordAudit} from "@/lib/audit";
import {withDbTransaction} from "@/lib/db-transaction";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import OrganizationDB from "@/models/OrganizationDB";
const result=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const input=z.object({organizationId:z.string().regex(/^[a-f0-9]{24}$/i),bps:z.number().int().min(0).max(10000).nullable(),minimumPerPaidTicketCents:z.number().int().min(0).max(99999999).nullable()}).strict();
async function handleGET(request:NextRequest){
 try{const admin=await getAdminSession(request);if(!admin)return result({},403);await dbConnect();if(!await allowFinancialAction("commission-search",admin.id,15))return result({},429);
 const q=(request.nextUrl.searchParams.get("q")??"").trim().slice(0,80);if(q.length<2)return result({organizations:[]});const escaped=q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const rows=await OrganizationDB.find({active:true,name:{$regex:escaped,$options:"i"}}).select("_id name ticketCommissionBps ticketMinimumFeeCents").sort({name:1,_id:1}).limit(30).lean<{_id:unknown;name:string;ticketCommissionBps?:number|null;ticketMinimumFeeCents?:number|null}[]>();
 return result({organizations:rows.map(row=>({id:String(row._id),name:row.name,bps:row.ticketCommissionBps??null,minimumPerPaidTicketCents:row.ticketMinimumFeeCents??null}))});
 }catch{return result({},503);}
}
async function handlePATCH(request:NextRequest){
 try{if(request.headers.get("origin")!==request.nextUrl.origin)return result({},403);const admin=await getAdminSession(request);if(!admin)return result({},403);await dbConnect();if(!await allowFinancialAction("commission-update",admin.id,5))return result({},429);
 const parsed=input.safeParse(await readSmallJson(request,512));if(!parsed.success)return result({},400);const {organizationId,bps,minimumPerPaidTicketCents}=parsed.data;
 const saved=await withDbTransaction(async session=>{const org=await OrganizationDB.findOneAndUpdate({_id:organizationId,active:true},{$set:{ticketCommissionBps:bps,ticketMinimumFeeCents:minimumPerPaidTicketCents}},{new:true,session,runValidators:true});if(!org)return false;await recordAudit({actorId:admin.id,role:"admin",organizationId,resourceId:organizationId,action:"ticket.commission.update",reason:"bps="+(bps??"default")+";minimum="+(minimumPerPaidTicketCents??"default")},session);return true;});return result({saved},saved?200:404);
 }catch{return result({},503);}
}

export const GET = withApiContract({
  method: "GET", route: "/api/admin/ticket-commission", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: "handler",
  unauthorizedStatus: 403, reason: "Financial service applies subject-specific search/update limits before access.",
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/ticket-commission", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 512 }, origin: "same-origin",
  rate: "handler",
  unauthorizedStatus: 403, reason: "Financial service applies subject-specific search/update limits before access.",
}, handlePATCH);
