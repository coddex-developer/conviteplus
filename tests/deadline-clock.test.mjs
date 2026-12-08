import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../lib/deadline-clock.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const mod={exports:{}};
Function("module","exports",outputText)(mod,mod.exports);
const {deadlinePassed,deadlinePollDelay}=mod.exports;
test("display expiry boundary is inclusive, including UTC offsets",()=>{
 const deadline="2030-06-12T16:00:00-03:00",target=Date.parse(deadline);
 assert.equal(deadlinePassed(deadline,target-1),false);
 assert.equal(deadlinePassed(deadline,target),true);
 assert.equal(deadlinePassed(deadline,target+1),true);
});
test("invalid or absent deadlines do not invent expiration",()=>{
 for(const d of [undefined,null,"","invalid"])assert.equal(deadlinePassed(d,0),false);
 assert.equal(deadlinePassed("2030-06-12",NaN),false);
});
test("polling wakes at near deadline and bounds long or invalid intervals",()=>{
 const deadline="2030-06-12T19:00:00Z",target=Date.parse(deadline);
 assert.equal(deadlinePollDelay(deadline,target-1),1);
 assert.equal(deadlinePollDelay(deadline,target-1000),1000);
 assert.equal(deadlinePollDelay(deadline,target-99999999999),30000);
 assert.equal(deadlinePollDelay(deadline,target),30000);
 assert.equal(deadlinePollDelay("invalid",target),30000);
});
