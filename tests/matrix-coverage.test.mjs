import {test,expect} from "vitest";
import {mkdtemp,mkdir,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {selectedMatrix} from "./fixtures/invitation-matrix.mjs";
const require=createRequire(import.meta.url);
const {PNG}=createRequire(require.resolve("qrcode"))("pngjs");
test("matrix completeness distinguishes themes and browsers and rejects missing or duplicate cases",async()=>{
 const root=await mkdtemp(join(tmpdir(),"cp-matrix-verifier-"));
 const output=join(root,"coverage.json");
 const image=PNG.sync.write({width:1,height:1,data:Buffer.from([0,0,0,255])});
 const run=()=>spawnSync(process.execPath,["scripts/verify-invitation-matrix.mjs",root,output],{encoding:"utf8",env:{...process.env,CP_MATRIX_EFFECT:"pilot"}});
 async function fixture(f,theme,project,folder){
  const dir=join(root,folder);
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,"matrix.json"),JSON.stringify({key:f.key,template:f.template,...f.design,theme,project,geometry:{viewportWidth:390},reducedMotion:true}));
  for(const file of ["matrix-invitation.png","matrix-confirmed.png",...(f.design.opening==="none"?[]:["matrix-opening.png"])])await writeFile(join(dir,file),image);
 }
 try{
  const fs=selectedMatrix("pilot");let i=0;
  for(const f of fs)for(const theme of ["light","dark"])for(const project of ["desktop","mobile-webkit"])await fixture(f,theme,project,"case-"+i++);
  let result=run();
  expect(result.status,result.stderr+result.stdout).toBe(0);
  let coverage=JSON.parse(await readFile(output,"utf8"));
  expect(coverage.complete).toBe(fs.length*4);
  expect(coverage.missing).toEqual([]);
  expect(new Set(coverage.cases.map(c=>c.caseKey)).size).toBe(fs.length*4);
  await rm(join(root,"case-0","matrix-confirmed.png"));
  result=run();
  expect(result.status).toBe(1);
  coverage=JSON.parse(await readFile(output,"utf8"));
  expect(coverage.missing).toHaveLength(1);
  await writeFile(join(root,"case-0","matrix-confirmed.png"),image);
  await fixture(fs[0],"light","desktop","duplicate");
  expect(run().status).toBe(1);
  coverage=JSON.parse(await readFile(output,"utf8"));
  expect(coverage.errors.some(e=>e.error.includes("Duplicate case"))).toBe(true);
 }finally{await rm(root,{recursive:true,force:true});}
});
