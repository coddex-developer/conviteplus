import { withApiContract } from "@/shared/http/contract";
import { createHash, randomUUID } from "node:crypto";
import { eventImageUploadParameters, validatedImageUpload } from "@/lib/cloudinary-upload-policy";
import { isSameOriginMutation } from "@/shared/http/route";
import { NextRequest, NextResponse } from "next/server";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";

const limit=4*1024*1024;
function matchesType(bytes:Uint8Array,type:string){
 if(type==="image/jpeg")return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(type==="image/png")return [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 return type==="image/webp"&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
}
const error=(message:string,status:number)=>NextResponse.json({message},{status,headers:{"Cache-Control":"no-store"}});
async function handlePOST(request:NextRequest){
 if(!isSameOriginMutation(request))return error("Origem não autorizada.",403);
 const scope=await getOrganizerScope(request);if(!scope)return organizerAuthorizationError();
 try{
  if(!await allowFinancialAction("rich-image",String(scope.userId),20))return error("Limite de envios atingido.",429);
  const length=Number(request.headers.get("content-length")??0);
  if(length>limit+65536)return error("Imagem acima de 4 MB.",413);
  const raw=await request.formData();
  if ([...raw.keys()].length !== 1 || raw.getAll("file").length !== 1) return error("Envie somente uma imagem.",400);
  const file=raw.get("file");
  if(!(file instanceof File)||file.size<=0||file.size>limit||!matchesType(new Uint8Array(await file.slice(0,12).arrayBuffer()),file.type))return error("Use uma imagem JPG, PNG ou WebP de até 4 MB.",400);
  const c=await getCloudinaryCredentials();if(!c.cloudName||!c.apiKey||!c.apiSecret)return error("Upload de imagens indisponível.",503);
  const folder="conviteplus/events/rich-text",publicId=randomUUID(),timestamp=Math.floor(Date.now()/1000);
  const parameters=eventImageUploadParameters(folder,publicId,timestamp);
  const signature=createHash("sha1").update(Object.entries(parameters).map(([k,v])=>k+"="+v).join("&")+c.apiSecret).digest("hex");
  const form=new FormData();form.set("file",file);for(const [key,value] of Object.entries(parameters))form.set(key,value);form.set("api_key",c.apiKey);form.set("signature",signature);
  const response=await fetch("https://api.cloudinary.com/v1_1/"+encodeURIComponent(c.cloudName)+"/image/upload",{method:"POST",body:form,signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  const url=validatedImageUpload(data,c.cloudName,folder,publicId,limit);
  if(!response.ok||!url)return error("Imagem rejeitada pelo serviço.",422);
  return NextResponse.json({url},{headers:{"Cache-Control":"no-store"}});
 }catch{return error("Não foi possível enviar a imagem.",503);}
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/uploads/rich-image", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "form", maxBytes: 4259840 }, origin: "same-origin",
  rate: "handler",
  reason: "allowFinancialAction limita20envios/minuto por usuário; MIME, assinatura binária e tamanho do arquivo são validados.",
}, handlePOST);
