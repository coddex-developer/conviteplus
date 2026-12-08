import type {NextRequest} from "next/server";
import {defineRoute,RouteError} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import { z } from "zod";
import { getSupportViewer } from "@/lib/support-auth";
import { supportRoles, type SupportNotice } from "@/lib/support-display";
import SupportTicketDB from "@/models/SupportTicketDB";

type Viewer=NonNullable<Awaited<ReturnType<typeof getSupportViewer>>>;
const handle=defineRoute<NextRequest,{subject:string;viewer:Viewer}>({
 method:"GET",
 async authorize(request){
  const role=z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role"));
  if(!role.success)return null;
  try{
   const viewer=await getSupportViewer(request,role.data);
   return viewer?{subject:viewer.role+":"+viewer.id,viewer}:null;
  }catch{throw new RouteError("UNAVAILABLE");}
 },
 rateLimit:({subject})=>rateLimit("support:notifications:read",subject,120,60),
 async execute({principal}){
 const {viewer}=principal;
  const admin = viewer.role === "admin";
  const dateField = admin ? "lastRequesterMessageAt" : "lastAdminMessageAt";
  const filter = { ...viewer.scope, [admin ? "adminUnread" : "requesterUnread"]: true };
  const [count, rows] = await Promise.all([
    SupportTicketDB.countDocuments(filter),
    SupportTicketDB.find(filter).select("subject requesterName requesterRole lastRequesterMessageAt lastAdminMessageAt createdAt")
      .sort({ [dateField]: -1, _id: -1 }).limit(10).lean(),
  ]);
  const notices: SupportNotice[] = rows.map((row) => {
    const at = (admin ? row.lastRequesterMessageAt : row.lastAdminMessageAt) ?? row.createdAt;
    const name = row.requesterName || (row.requesterRole === "guest" ? "Um convidado" : "Um organizador");
    return {
      id: String(row._id),
      title: admin
        ? `${name} ${at.getTime() === row.createdAt.getTime() ? "abriu um novo chamado" : "enviou uma nova mensagem"}`
        : "O suporte enviou uma nova mensagem",
      subject: row.subject,
      at: at.toISOString(),
    };
  });
  return {count,notices};
 }
});
export async function GET(request:NextRequest){return handle(request);}
