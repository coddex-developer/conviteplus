import { withApiContract } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import {marketplaceSettings} from "@/lib/ticketing/marketplace";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { saveTicketSettings, ticketEncryptionReady, ticketIsolation } from "@/lib/ticketing/settings";
import { ticketFlags, ticketPublicFields, ticketSecretFields, type TicketSettingKey } from "@/lib/ticketing/settings-fields";
const keys = new Set<string>([...ticketFlags.map(([key])=>key),...ticketPublicFields,...ticketSecretFields]);
const error=(message:string,status:number)=>NextResponse.json({message},{status});
async function handlePATCH(request:NextRequest) {
  try {
    const actor=await getAdminSession(request);
    if(!actor) return error("Acesso não autorizado.",401);
    if(request.headers.get("origin")!==request.nextUrl.origin) return error("Origem inválida.",403);
    const body=z.record(z.string(),z.string().max(2000)).safeParse(await readSmallJson(request,32768));
    if(!body.success || !Object.keys(body.data).length) return error("Configuração inválida.",400);
    const data=body.data;
    for(const [key,value] of Object.entries(data)){
      if(!keys.has(key)) return error("Configuração desconhecida.",400);
      if(ticketFlags.some(([flag])=>flag===key) && !["true","false"].includes(value)) return error("Opção inválida.",400);
      if((ticketSecretFields as readonly string[]).includes(key) && (value.length<16 || value.length>500 || !ticketEncryptionReady())) return error("Credencial inválida ou chave de criptografia ausente.",422);
    }
    if(data.TICKETING_MP_CLIENT_ID!==undefined && !/^\d{1,40}$/.test(data.TICKETING_MP_CLIENT_ID)) return error("Client ID inválido.",422);
    if(data.TICKETING_MP_FEE_BPS!==undefined && (!/^\d{1,5}$/.test(data.TICKETING_MP_FEE_BPS)||Number(data.TICKETING_MP_FEE_BPS)>10000)) return error("Comissão inválida.",422);
    if(data.TICKETING_MP_MIN_FEE_CENTS!==undefined&&(!/^\d{1,8}$/.test(data.TICKETING_MP_MIN_FEE_CENTS)||Number(data.TICKETING_MP_MIN_FEE_CENTS)>99999999))return error("Taxa mínima inválida.",422);
    for(const [key,max] of [["TICKETING_MAX_CAPACITY",100000],["TICKETING_MAX_EVENTS_PER_ORGANIZER",1000]] as const){const value=data[key];if(value!==undefined&&(!/^\d{1,6}$/.test(value)||Number(value)<1||Number(value)>max))return error("Limite inválido.",422);}
    if(data.TICKETING_MP_ORIGIN!==undefined){
      try {const u=new URL(data.TICKETING_MP_ORIGIN);if(u.protocol!=="https:" || u.href!==u.origin+"/")throw new Error();data.TICKETING_MP_ORIGIN=u.origin;}catch{return error("Informe uma origem HTTPS sem caminho.",422);}
    }
    if(data.TICKETING_EMAIL_TEST_RECIPIENTS!==undefined){
      const emails=data.TICKETING_EMAIL_TEST_RECIPIENTS.split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
      if(emails.length>5 || emails.some(email=>!z.email().safeParse(email).success))return error("Informe até cinco e-mails válidos.",422);
      data.TICKETING_EMAIL_TEST_RECIPIENTS=emails.join(",");
    }
    if(Object.entries(data).some(([key,value])=>value==="true" && key.endsWith("_TEST_ENABLED")) && !ticketIsolation())return error("Ativação exige banco de homologação isolado.",409);
    const mode=ticketMarketplaceMode();
    if(data.TICKETING_MARKETPLACE_PRODUCTION_ENABLED==="true"&&(mode!=="production"||process.env.TICKETING_LIVE_READY!=="true"))return error("Marketplace real exige ambiente de produção e liberação técnica.",409);
    if(data.TICKETING_SALES_PAUSED==="false"&&!await marketplaceSettings())return error("Configure e habilite o Marketplace antes de abrir as vendas.",409);
    await saveTicketSettings(data as Partial<Record<TicketSettingKey,string>>,actor.id);
    return NextResponse.json({saved:true});
  }catch{return error("Não foi possível salvar as configurações.",500);}
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/ticketing-settings", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 32768 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
