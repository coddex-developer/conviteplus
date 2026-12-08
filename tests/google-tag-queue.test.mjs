import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../lib/marketing/google-tag-queue.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const mod={exports:{}};
Function("module","exports",outputText)(mod,mod.exports);
test("gtag queue preserves the external command representation and order",()=>{
 const queue=[],gtag=mod.exports.createGoogleTagQueue(queue);
 const defaultConsent={analytics_storage:"denied",ad_storage:"denied"};
 gtag("consent","default",defaultConsent);
 gtag("event","test",{send_to:"AW-123"});
 assert.equal(queue.length,2);
 for(const item of queue){assert.equal(Object.prototype.toString.call(item),"[object Arguments]");assert.equal(Array.isArray(item),false);}
 assert.deepEqual(Array.from(queue[0]),["consent","default",defaultConsent]);
 assert.deepEqual(Array.from(queue[1]),["event","test",{send_to:"AW-123"}]);
});
