import {createHash} from "node:crypto";
import {SignJWT,importPKCS8} from "jose";

export function googleWalletSettings(env:NodeJS.ProcessEnv=process.env){
 if(env.GOOGLE_WALLET_ENABLED!=="true"||(env.VERCEL_ENV||env.NODE_ENV)!=="production")return null;
 const issuer=env.GOOGLE_WALLET_ISSUER_ID??"",classId=env.GOOGLE_WALLET_CLASS_ID??"",email=env.GOOGLE_WALLET_SERVICE_EMAIL??"",privateKey=(env.GOOGLE_WALLET_PRIVATE_KEY??"").replace(/\\n/g,"\n");
 if(!/^\d{5,32}$/.test(issuer)||!classId.startsWith(issuer+".")||!/^\d+\.[a-zA-Z0-9_.-]{1,100}$/.test(classId)||!/^[-a-z0-9.]+@[-a-z0-9.]+\.iam\.gserviceaccount\.com$/.test(email)||!privateKey.startsWith("-----BEGIN PRIVATE KEY-----")||privateKey.length>12000)return null;
 try{const origin=new URL(env.GOOGLE_WALLET_PUBLIC_ORIGIN??"");if(origin.protocol!=="https:"||origin.href!==origin.origin+"/"||origin.username||origin.password)return null;return {issuer,classId,email,privateKey,origin:origin.origin,host:origin.hostname};}catch{return null;}
}
type Settings=NonNullable<ReturnType<typeof googleWalletSettings>>;
const local=(value:string)=>({defaultValue:{language:"pt-BR",value}});
/** A Wallet card is only an informational shortcut. It is never an admission credential. */
export async function googleWalletSaveUrl(settings:Settings,input:{ticketId:string;holderId:string;eventName:string}){
 const objectSuffix=createHash("sha256").update("wallet-card:"+input.ticketId+":"+input.holderId).digest("hex");
 const card={
  id:settings.issuer+".cp_"+objectSuffix,classId:settings.classId,state:"ACTIVE",
  cardTitle:local("ConvitePlus · Ingressos"),header:local(input.eventName.slice(0,120)||"Evento"),subheader:local("Cartão informativo"),
  hexBackgroundColor:"#315bb1",
  logo:{sourceUri:{uri:settings.origin+"/images/logoIcon.png"},contentDescription:local("ConvitePlus")},
  textModulesData:[{id:"admission",header:"Entrada",body:"Este cartão não autoriza entrada. Abra sua carteira autenticada para conferir o estado do ingresso e gerar o QR Code temporário."}],
  linksModuleData:{uris:[{id:"wallet",uri:settings.origin+"/convidado/ingressos",description:"Abrir carteira ConvitePlus"}]}
 };
 const key=await importPKCS8(settings.privateKey,"RS256");
 const token=await new SignJWT({typ:"savetowallet",origins:[settings.host],payload:{genericObjects:[card]}}).setProtectedHeader({alg:"RS256",typ:"JWT"}).setIssuer(settings.email).setAudience("google").setIssuedAt().setExpirationTime("5m").sign(key);
 return "https://pay.google.com/gp/v/save/"+token;
}
