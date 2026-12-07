import {createHash,createPrivateKey,X509Certificate} from "node:crypto";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {PKPass} from "passkit-generator";
export function appleWalletSettings(env:NodeJS.ProcessEnv=process.env){
 if(env.APPLE_WALLET_ENABLED!=="true"||(env.VERCEL_ENV||env.NODE_ENV)!=="production"||env.TICKETING_ISOLATED_TEST_DATABASE==="true")return null;
 const passTypeIdentifier=env.APPLE_WALLET_PASS_TYPE_ID??"",teamIdentifier=env.APPLE_WALLET_TEAM_ID??"";
 const pem=(value:string|undefined)=>(value??"").replace(/\\n/g,"\n");
 const signerCert=pem(env.APPLE_WALLET_SIGNER_CERT),signerKey=pem(env.APPLE_WALLET_SIGNER_KEY),wwdr=pem(env.APPLE_WALLET_WWDR_CERT),signerKeyPassphrase=env.APPLE_WALLET_KEY_PASSPHRASE||undefined;
 if(!/^pass\.[A-Za-z0-9.-]{1,150}$/.test(passTypeIdentifier)||!(/^[A-Z0-9]{10}$/.test(teamIdentifier))||[signerCert,signerKey,wwdr].some(v=>!v||v.length>32768))return null;
 try{
  const origin=new URL(env.APPLE_WALLET_PUBLIC_ORIGIN??"");if(origin.protocol!=="https:"||origin.href!==origin.origin+"/"||origin.username||origin.password)return null;
  const cert=new X509Certificate(signerCert),ca=new X509Certificate(wwdr),key=createPrivateKey({key:signerKey,passphrase:signerKeyPassphrase});
  const now=Date.now();if([cert,ca].some(c=>Date.parse(c.validFrom)>now||Date.parse(c.validTo)<=now)||!cert.checkPrivateKey(key)||!cert.checkIssued(ca)||!cert.verify(ca.publicKey))return null;
  // The pass certificate must identify this Apple team and Pass Type ID.
  const lines=cert.subject.split("\n");if(!lines.includes("OU="+teamIdentifier)||!lines.includes("UID="+passTypeIdentifier))return null;
  return {passTypeIdentifier,teamIdentifier,origin:origin.origin,signerCert,signerKey,wwdr,signerKeyPassphrase};
 }catch{return null;}
}
type Settings=NonNullable<ReturnType<typeof appleWalletSettings>>;
export async function appleWalletPass(settings:Settings,input:{ticketId:string;holderId:string;eventName:string}){
 const serialNumber=createHash("sha256").update("apple-wallet-card:"+input.ticketId+":"+input.holderId).digest("hex");
 const passJson={formatVersion:1,passTypeIdentifier:settings.passTypeIdentifier,teamIdentifier:settings.teamIdentifier,serialNumber,organizationName:"ConvitePlus",description:"Cartão informativo do evento ConvitePlus",logoText:"ConvitePlus",foregroundColor:"rgb(255,255,255)",backgroundColor:"rgb(30,58,138)",labelColor:"rgb(230,235,255)",generic:{primaryFields:[{key:"event",label:"EVENTO",value:input.eventName.slice(0,120)||"Evento"}],secondaryFields:[{key:"status",label:"CARTÃO INFORMATIVO",value:"Não autoriza entrada"}],backFields:[{key:"admission",label:"Como entrar",value:"Gere o QR Code temporário na carteira autenticada do ConvitePlus. Este cartão não comprova ingresso válido."},{key:"wallet",label:"Carteira ConvitePlus",value:settings.origin+"/convidado/ingressos"}]}};
 const [icon,icon2,icon3]=await Promise.all([readFile(path.join(process.cwd(),"public/wallet/icon.png")),readFile(path.join(process.cwd(),"public/wallet/icon@2x.png")),readFile(path.join(process.cwd(),"public/wallet/icon@3x.png"))]);
 const pass=new PKPass({"pass.json":Buffer.from(JSON.stringify(passJson)),"icon.png":icon,"icon@2x.png":icon2,"icon@3x.png":icon3},{wwdr:settings.wwdr,signerCert:settings.signerCert,signerKey:settings.signerKey,signerKeyPassphrase:settings.signerKeyPassphrase});
 return pass.getAsBuffer();
}
