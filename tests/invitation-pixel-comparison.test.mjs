import assert from "node:assert/strict";
import { test } from "vitest";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createRequire} from "node:module";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {comparePixels,compareDirectories,indexCaptures} from "../scripts/compare-invitation-visual.mjs";
const require=createRequire(import.meta.url);
const {PNG}=createRequire(require.resolve("qrcode"))("pngjs");
const pixel=(r=0)=>({width:1,height:1,data:Buffer.from([r,0,0,255])});
test("compares decoded pixels, not compressed file bytes",()=>{
 assert.equal(comparePixels(pixel(),pixel()).status,"identical");
 assert.deepEqual(comparePixels(pixel(),pixel(10)),{status:"pixels_changed",width:1,height:1,changedPixels:1,totalPixels:1,changedRatio:1,maxChannelDelta:10});
 assert.equal(comparePixels(pixel(),{width:2,height:1,data:Buffer.alloc(8)}).status,"dimensions_changed");
});
test("indexes both sets; does not hide missing or added snapshots",async t=>{
 const root=await mkdtemp(join(tmpdir(),"cp-visual-"));t.onTestFinished(()=>rm(root,{recursive:true,force:true}));
 async function save(base,folder,r,name="invitation.png"){
  const dir=join(root,base,folder);await mkdir(dir,{recursive:true});await writeFile(join(dir,name),PNG.sync.write(pixel(r)));
 }
 await save("reference","model-a",0);await save("reference","model-b",10);
 await save("current","model-a",20);await save("current","model-c",0);
 await save("current","model-c",0,"panel-light.png");
 const report=await compareDirectories(join(root,"reference"),join(root,"current"));
 assert.deepEqual(report.counts,{pixels_changed:1,missing_current:1,new_current:1});
 assert.equal(report.referenceCount,2);assert.equal(report.currentCount,2);
 assert.match(report.entries[0].referencePixelSha256,/^[a-f0-9]{64}$/);
});
test("rejects duplicate names and empty capture sets",async t=>{
 const root=await mkdtemp(join(tmpdir(),"cp-visual-"));t.onTestFinished(()=>rm(root,{recursive:true,force:true}));
 for(const base of ["a","b"]){const dir=join(root,base,"same");await mkdir(dir,{recursive:true});await writeFile(join(dir,"invitation.png"),PNG.sync.write(pixel()));}
 await assert.rejects(indexCaptures(root),/Duplicate visual capture/);
 const empty=join(root,"empty");await mkdir(empty);
 await assert.rejects(compareDirectories(empty,join(root,"a")),/Empty reference/);
});

test("CLI blocks changed pixels and preserves the report and reference",async t=>{
 const root=await mkdtemp(join(tmpdir(),"cp-visual-gate-"));
 t.onTestFinished(()=>rm(root,{recursive:true,force:true}));
 const reference=join(root,"reference","model");
 const current=join(root,"current","model");
 await mkdir(reference,{recursive:true});await mkdir(current,{recursive:true});
 const original=PNG.sync.write(pixel(5));
 await writeFile(join(reference,"invitation.png"),original);
 await writeFile(join(current,"invitation.png"),PNG.sync.write(pixel(6)));
 const report=join(root,"report.json");
 const args=[fileURLToPath(new URL("../scripts/compare-invitation-visual.mjs",import.meta.url)),join(root,"reference"),join(root,"current"),report];
 const failed=spawnSync(process.execPath,args,{encoding:"utf8"});
 assert.equal(failed.status,1,failed.stderr);
 assert.match(failed.stderr,/Visual reference mismatch/);
 assert.deepEqual(JSON.parse(await readFile(report,"utf8")).counts,{pixels_changed:1});
 assert.deepEqual(await readFile(join(reference,"invitation.png")),original);
 await writeFile(join(current,"invitation.png"),original);
 const passed=spawnSync(process.execPath,args,{encoding:"utf8"});
 assert.equal(passed.status,0,passed.stderr);
 assert.deepEqual(JSON.parse(await readFile(report,"utf8")).counts,{identical:1});
});
