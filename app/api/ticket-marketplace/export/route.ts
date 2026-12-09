import { withApiContract } from "@/shared/http/contract";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getOrganizerScope} from "@/lib/organizer-auth";
import {getAdminSession} from "@/lib/admin-auth";
import {isSellerOwner} from "@/lib/ticketing/marketplace";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {recordAudit} from "@/lib/audit";
import {csvLine} from "@/lib/ticketing/csv";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventDB from "@/models/EventDB";
import {Types} from "mongoose";
async function handleGET(request:NextRequest) {
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return new NextResponse(null,{status:404});
 try {
  await dbConnect();
  const role=request.nextUrl.searchParams.get("role");
  const event=request.nextUrl.searchParams.get("event");
  if(event&&!/^[a-f0-9]{24}$/i.test(event))return new NextResponse(null,{status:400});
  const mode=ticketMarketplaceMode();if(!mode)return new NextResponse(null,{status:404});
  const filter:Record<string,unknown>={mode};
  let actorId:string|Types.ObjectId, organizationId:Types.ObjectId|undefined;
  if(role==="admin"){const admin=await getAdminSession(request);if(!admin)return new NextResponse(null,{status:403});actorId=admin.id;}
  else if(role==="organizer"){const scope=await getOrganizerScope(request);if(!scope||!await isSellerOwner(scope))return new NextResponse(null,{status:403});actorId=scope.userId;organizationId=new Types.ObjectId(String(scope.organizationId));filter.organizationId=organizationId;}
  else return new NextResponse(null,{status:400});
  if(event){if(!await EventDB.exists({_id:event,...(organizationId?{organizationId}:{})}))return new NextResponse(null,{status:404});filter.eventId=event;}
  if(!await allowFinancialAction("csv-export",String(actorId),3))return new NextResponse(null,{status:429});
  const rows=await EventTicketOrderDB.find(filter).select("_id eventId status grossCents feeCents providerFeeCents netCents releaseStatus releaseAt refundedCents refundState financialReview reviewReason createdAt lastVerifiedAt").sort({_id:1}).limit(10001).lean();
  if(rows.length>10000)return NextResponse.json({code:"EXPORT_LIMIT",message:"Selecione um evento para limitar a exportação."},{status:409});
  const lines=[csvLine(["Ambiente","Pedido","Evento","Estado","Bruto (centavos)","Comissão contratada (centavos)","Tarifa informada (centavos)","Líquido informado (centavos)","Liberação","Data de liberação","Estorno (centavos)","Estado do estorno","Revisão","Motivo","Criação","Última consulta"])];
  for(const row of rows)lines.push(csvLine([mode,row._id,row.eventId,row.status,row.grossCents,row.feeCents,row.providerFeeCents,row.netCents,row.releaseStatus,row.releaseAt,row.refundedCents,row.refundState,row.financialReview,row.reviewReason,row.createdAt,row.lastVerifiedAt]));
  await recordAudit({actorId,role:role as "admin"|"organizer",organizationId,resourceId:event??actorId,action:"ticket.finance.export"});
  return new NextResponse("\uFEFF"+lines.join(""),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=conviteplus-ingressos-"+(mode==="test"?"teste":"real")+".csv","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return new NextResponse(null,{status:503});}
}

export const GET = withApiContract({
  method: "GET", route: "/api/ticket-marketplace/export", kind: "capability",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" && ticketMarketplaceMode() ? null : new NextResponse(null, { status: 404 }); },
  body: { type: "none" }, origin: "none",
  rate: "handler",
  reason: "O handler autentica o papel real e limita por identidade com allowFinancialAction antes do serviço financeiro.",
  response: "preserve",
}, handleGET);
