import { test } from "vitest";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {generateKeyPairSync} from "node:crypto";
import ts from "typescript";
import {jwtVerify} from "jose";
test("Wallet card is signed and contains no admission code or account identifier",async()=>{
 const source=readFileSync(new URL("../lib/ticketing/google-wallet.ts",import.meta.url),"utf8");
 const transpiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 // Load the real implementation without rewriting package import paths.
 const joseUrl=import.meta.resolve("jose");
 const {googleWalletSettings,googleWalletSaveUrl}=await import("data:text/javascript;base64,"+Buffer.from(transpiled.replace('from "jose"','from '+JSON.stringify(joseUrl))).toString("base64"));
 const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
 const env={VERCEL_ENV:"production",GOOGLE_WALLET_ENABLED:"true",GOOGLE_WALLET_ISSUER_ID:"123456",GOOGLE_WALLET_CLASS_ID:"123456.cp",GOOGLE_WALLET_SERVICE_EMAIL:"cp@project.iam.gserviceaccount.com",GOOGLE_WALLET_PRIVATE_KEY:privateKey.export({type:"pkcs8",format:"pem"}),GOOGLE_WALLET_PUBLIC_ORIGIN:"https://example.invalid"};
 assert.equal(googleWalletSettings({...env,VERCEL_ENV:"preview"}),null);
 assert.equal(googleWalletSettings({...env,GOOGLE_WALLET_CLASS_ID:"654321.cp"}),null);
 const cfg=googleWalletSettings(env);assert.ok(cfg);
 const url=await googleWalletSaveUrl(cfg,{ticketId:"private-ticket-id",holderId:"private-holder-id",eventName:"Evento CI"});
 assert.match(url,/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
 const {payload}=await jwtVerify(url.split("/").at(-1),publicKey,{issuer:env.GOOGLE_WALLET_SERVICE_EMAIL,audience:"google",algorithms:["RS256"]});
 assert.equal(payload.typ,"savetowallet");
 const card=payload.payload.genericObjects[0];
 assert.equal(card.classId,env.GOOGLE_WALLET_CLASS_ID);assert.equal(card.barcode,undefined);assert.equal(card.rotatingBarcode,undefined);
 assert.equal(card.linksModuleData.uris[0].uri,"https://example.invalid/convidado/ingressos");
 assert.doesNotMatch(JSON.stringify(payload),/private-ticket-id|private-holder-id|CP1_/);
});
