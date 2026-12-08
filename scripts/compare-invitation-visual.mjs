// Compare only synthetic invitation captures, not panel screenshots or customer files.
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {readdir,readFile,writeFile,mkdir} from "node:fs/promises";
import {basename,dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
// qrcode already depends on pngjs 5.0.0 in package-lock.json. Resolve it
// from its actual parent instead of assuming a transitive package is hoisted.
const require=createRequire(import.meta.url);
const {PNG}=createRequire(require.resolve("qrcode"))("pngjs");
const captureNames=new Set(["invitation.png","opening.png","closed.png","dark-root.png"]);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
export async function indexCaptures(root,dir=root,map=new Map()){
 for(const item of await readdir(dir,{withFileTypes:true})){
  if(item.isSymbolicLink())throw Error("Unexpected symlink in visual evidence");
  const path=join(dir,item.name);
  if(item.isDirectory())await indexCaptures(root,path,map);
  else if(item.isFile()&&captureNames.has(item.name)){
   const key=basename(dirname(path))+"/"+item.name;
   if(map.has(key))throw Error("Duplicate visual capture: "+key);
   map.set(key,path);
  }
 }
 return map;
}
export function comparePixels(a,b){
 if(a.width!==b.width||a.height!==b.height)return {status:"dimensions_changed",reference:{width:a.width,height:a.height},current:{width:b.width,height:b.height}};
 const total=a.width*a.height;
 let changed=0,maxChannelDelta=0;
 for(let i=0;i<total*4;i+=4){
  let delta=0;
  for(let channel=0;channel<4;channel++)delta=Math.max(delta,Math.abs(a.data[i+channel]-b.data[i+channel]));
  if(delta)changed++;
  maxChannelDelta=Math.max(maxChannelDelta,delta);
 }
 return {status:changed?"pixels_changed":"identical",width:a.width,height:a.height,changedPixels:changed,totalPixels:total,changedRatio:changed/total,maxChannelDelta};
}
export async function compareDirectories(reference,current){
 const [before,after]=await Promise.all([indexCaptures(reference),indexCaptures(current)]);
 if(before.size===0||after.size===0)throw Error("Empty reference or candidate capture set");
 const entries=[];
 for(const key of [...new Set([...before.keys(),...after.keys()])].sort()){
  const oldPath=before.get(key),newPath=after.get(key);
  if(!oldPath||!newPath){entries.push({key,status:oldPath?"missing_current":"new_current"});continue;}
  const [oldBytes,newBytes]=await Promise.all([readFile(oldPath),readFile(newPath)]);
  const a=PNG.sync.read(oldBytes),b=PNG.sync.read(newBytes);
  entries.push({key,...comparePixels(a,b),referencePixelSha256:sha(a.data),currentPixelSha256:sha(b.data)});
 }
 const counts={};
 for(const e of entries)counts[e.status]=(counts[e.status]??0)+1;
 return {schemaVersion:1,method:"exact decoded RGBA comparison; no tolerance or automatic approval",referenceCount:before.size,currentCount:after.size,counts,entries};
}
async function main(){
 const [reference,current,output]=process.argv.slice(2);
 if(!reference||!current||!output)throw Error("Usage: node scripts/compare-invitation-visual.mjs REFERENCE CURRENT REPORT.json");
 const report=await compareDirectories(resolve(reference),resolve(current));
 await mkdir(dirname(resolve(output)),{recursive:true});
 await writeFile(output,JSON.stringify(report,null,2)+"\n");
 console.log("Invitation visual comparison:",JSON.stringify({referenceCount:report.referenceCount,currentCount:report.currentCount,counts:report.counts}));
 const differences=report.entries.filter(entry=>entry.status!=="identical");
 if(differences.length){
  for(const entry of differences)console.error("Visual regression:",JSON.stringify(entry));
  throw Error("Visual reference mismatch: "+differences.length+" capture(s); review required, reference unchanged");
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
