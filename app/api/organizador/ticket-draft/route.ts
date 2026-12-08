import { withApiContract } from "@/shared/http/contract";
import {NextRequest,NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {getOrganizerScope} from "@/lib/organizer-auth";
import {ticketValue} from "@/lib/ticketing/settings";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {ticketDraftWriteSchema,ticketDraftDeleteSchema} from "@/lib/ticketing/text-draft";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import TicketTextDraftDB from "@/models/TicketTextDraftDB";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorize(request:NextRequest){
 const scope=await getOrganizerScope(request);
 if(!scope||await ticketValue("TICKETING_EXPERIMENTAL")!=="true"||!await OrganizationMemberDB.exists({...scope,role:"owner",active:true}))return null;
 return {_id:String(scope.organizationId)+":"+String(scope.userId),...scope};
}
async function handleGET(request:NextRequest){
 try{const scope=await authorize(request);if(!scope)return reply({},403);
 const row=await TicketTextDraftDB.findOne(scope).select("fields revision").lean();
 return reply({draft:row?{fields:row.fields,revision:row.revision}:null});}catch{return reply({},503);}
}
async function handlePUT(request:NextRequest){
 try{if(!sameOrigin(request))return reply({},403);const scope=await authorize(request);if(!scope)return reply({},403);
 if(!await allowFinancialAction("ticket-draft-write",String(scope.userId),60))return reply({},429);
 const parsed=ticketDraftWriteSchema.safeParse(await readSmallJson(request,196608));if(!parsed.success)return reply({},400);
 const revision=randomUUID();
 if(parsed.data.revision===null){try{await TicketTextDraftDB.create({...scope,revision,fields:parsed.data.fields});}catch(error){if(error&&typeof error==="object"&&"code" in error&&error.code===11000)return reply({},409);throw error;}}
 else{const result=await TicketTextDraftDB.updateOne({...scope,revision:parsed.data.revision},{$set:{revision,fields:parsed.data.fields}},{runValidators:true});if(result.modifiedCount!==1)return reply({},409);}
 return reply({revision});}catch{return reply({},503);}
}
async function handleDELETE(request:NextRequest){
 try{if(!sameOrigin(request))return reply({},403);const scope=await authorize(request);if(!scope)return reply({},403);
 if(!await allowFinancialAction("ticket-draft-delete",String(scope.userId),10))return reply({},429);
 const parsed=ticketDraftDeleteSchema.safeParse(await readSmallJson(request,256));if(!parsed.success)return reply({},400);
 const r=await TicketTextDraftDB.deleteOne({...scope,revision:parsed.data.revision});return reply({deleted:r.deletedCount===1},r.deletedCount?200:409);
 }catch{return reply({},503);}
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/ticket-draft", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PUT = withApiContract({
  method: "PUT", route: "/api/organizador/ticket-draft", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 196608 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handlePUT);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/ticket-draft", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 403 }); },
  unauthorizedStatus: 403,
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction aplica o limite específico por usuário após verificar papel e recurso.",
}, handleDELETE);
