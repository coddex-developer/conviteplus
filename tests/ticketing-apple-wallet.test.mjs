import { test } from "vitest";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import ts from "typescript";
test("signed Apple informational pass contains no admission token or raw holder id",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"cp-wallet-"));
 try{
  const root=join(dir,"root.pem"),rootKey=join(dir,"root.key"),key=join(dir,"signer.key"),cert=join(dir,"signer.pem"),csr=join(dir,"signer.csr"),out=join(dir,"pass.pkpass");
  const run=(args)=>execFileSync("openssl",args,{stdio:"pipe"});
  run(["req","-x509","-newkey","rsa:2048","-nodes","-keyout",rootKey,"-out",root,"-days","2","-subj","/CN=CI Root","-addext","basicConstraints=critical,CA:TRUE"]);
  run(["req","-new","-newkey","rsa:2048","-nodes","-keyout",key,"-out",csr,"-subj","/CN=CI Wallet/OU=ABCDE12345/UID=pass.invalid.ci"]);
  run(["x509","-req","-in",csr,"-CA",root,"-CAkey",rootKey,"-CAcreateserial","-out",cert,"-days","2"]);
  const src=readFileSync(new URL("../lib/ticketing/apple-wallet.ts",import.meta.url),"utf8");
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace('from "passkit-generator"','from '+JSON.stringify(import.meta.resolve("passkit-generator")));
  const {appleWalletSettings,appleWalletPass}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
  const env={VERCEL_ENV:"production",APPLE_WALLET_ENABLED:"true",APPLE_WALLET_PASS_TYPE_ID:"pass.invalid.ci",APPLE_WALLET_TEAM_ID:"ABCDE12345",APPLE_WALLET_SIGNER_CERT:readFileSync(cert,"utf8"),APPLE_WALLET_SIGNER_KEY:readFileSync(key,"utf8"),APPLE_WALLET_WWDR_CERT:readFileSync(root,"utf8"),APPLE_WALLET_PUBLIC_ORIGIN:"https://example.invalid"};
  assert.equal(appleWalletSettings({...env,VERCEL_ENV:"preview"}),null);
  assert.equal(appleWalletSettings({...env,APPLE_WALLET_TEAM_ID:"XXXXX12345"}),null);
  assert.equal(appleWalletSettings({...env,APPLE_WALLET_SIGNER_KEY:readFileSync(rootKey,"utf8")}),null);
  const settings=appleWalletSettings(env);assert.ok(settings);
  writeFileSync(out,await appleWalletPass(settings,{ticketId:"private-ticket",holderId:"private-holder",eventName:"Evento CI"}));
  const contents=execFileSync("unzip",["-p",out,"pass.json"],{encoding:"utf8"}),pass=JSON.parse(contents);
  assert.equal(pass.passTypeIdentifier,env.APPLE_WALLET_PASS_TYPE_ID);assert.equal(pass.generic.primaryFields[0].value,"Evento CI");assert.equal(pass.barcode,undefined);assert.equal(pass.barcodes,undefined);assert.doesNotMatch(contents,/private-ticket|private-holder|CP1_/);
  assert.ok(execFileSync("unzip",["-p",out,"signature"]).length>0);
  const manifest=JSON.parse(execFileSync("unzip",["-p",out,"manifest.json"],{encoding:"utf8"}));assert.ok(manifest["icon.png"]&&manifest["icon@2x.png"]&&manifest["icon@3x.png"]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
