import {readdir,readFile,writeFile,mkdir} from "node:fs/promises";
import {join,dirname,relative,resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {selectedMatrix} from "../tests/fixtures/invitation-matrix.mjs";

const root=resolve(process.argv[2]??"test-results");
const output=resolve(process.argv[3]??"test-results/matrix-coverage.json");
const scope=process.env.CP_MATRIX_EFFECT??"pilot";
const expected=new Map();
for(const f of selectedMatrix(scope))for(const theme of ["light","dark"])for(const project of ["desktop","mobile-webkit"]){
 const key=[f.key,theme,project].join("|");
 expected.set(key,{...f.design,template:f.template,theme,project});
}
async function walk(dir){
 const paths=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.isSymbolicLink())continue;
  const path=join(dir,entry.name);
  if(entry.isDirectory())paths.push(...await walk(path));
  else if(entry.isFile()&&entry.name==="matrix.json")paths.push(path);
 }
 return paths;
}
const seen=new Set(),errors=[],cases=[];
let manifests=[];
try{manifests=await walk(root);}catch(error){if(error.code!=="ENOENT")throw error;}
for(const path of manifests.sort()){
 try{
  const row=JSON.parse(await readFile(path,"utf8"));
  const key=[row.key,row.theme,row.project].join("|");
  const spec=expected.get(key);
  if(!spec)throw Error("Unexpected case: "+key);
  if(seen.has(key))throw Error("Duplicate case: "+key);
  seen.add(key);
  for(const [k,v] of Object.entries(spec))if(row[k]!==v)throw Error("Wrong "+k+" for "+key);
  if(row.reducedMotion!==true||!row.geometry||!(row.geometry.viewportWidth>0))throw Error("Incomplete case metadata: "+key);
  const required=["matrix-invitation.png","matrix-confirmed.png",...(row.opening==="none"?[]:["matrix-opening.png"])];
  const captures=[];
  for(const name of required){
   const bytes=await readFile(join(dirname(path),name));
   if(bytes.length<33||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a")throw Error("Invalid PNG: "+key+"/"+name);
   captures.push({name,bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash("sha256").update(bytes).digest("hex")});
  }
  cases.push({...row,caseKey:key,path:relative(root,dirname(path)).split(sep).join("/"),captures});
 }catch(error){errors.push({path:relative(root,path),error:String(error.message??error)});}
}
const approved=new Set(cases.map(c=>c.caseKey));
const missing=[...expected.keys()].filter(key=>!approved.has(key));
const summary={schemaVersion:1,scope,expected:expected.size,complete:cases.length,missing,errors,totalCaptures:cases.reduce((n,c)=>n+c.captures.length,0),totalBytes:cases.reduce((n,c)=>n+c.captures.reduce((sum,x)=>sum+x.bytes,0),0),cases};
await mkdir(dirname(output),{recursive:true});
await writeFile(output,JSON.stringify(summary,null,2)+"\n");
console.log("Matrix evidence:",JSON.stringify({scope,expected:summary.expected,complete:summary.complete,missing:missing.length,errors:errors.length,captures:summary.totalCaptures,bytes:summary.totalBytes}));
if(missing.length||errors.length||cases.length!==expected.size)process.exitCode=1;
