// AST inventory and regression gate. Browser tests separately prove runtime contracts.
import ts from "typescript";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,join,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import {walk} from "./audit-ui.mjs";
const literal=node=>node&&(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))?node.text:null;
const directName=node=>ts.isIdentifier(node)?node.text:ts.isPropertyAccessExpression(node)?node.name.text:null;
export function inspectFormSource(path,source){
 const ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const findings=[];
 function record(node,kind,detail){
  findings.push({kind,detail,line:ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1});
 }
 function visit(node){
  if(ts.isCallExpression(node)){
   const callee=node.expression,name=directName(callee);
   if(["alert","confirm","prompt"].includes(name??"")&&(ts.isIdentifier(callee)||(ts.isPropertyAccessExpression(callee)&&["window","globalThis","self"].includes(callee.expression.getText(ast)))))record(node,"browser-alert",name);
  }
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
   const tag=node.tagName.getText(ast);
   const typeAttr=node.attributes.properties.find(a=>ts.isJsxAttribute(a)&&a.name.getText(ast)==="type");
   const init=typeAttr?.initializer;
   const kind=init&&ts.isJsxExpression(init)?literal(init.expression):literal(init);
   if(["input","Input","AppInput","ControlInput","InvitationInput"].includes(tag)&&["date","datetime-local","time","month","week"].includes(kind))record(node,"native-date-time",kind);
   if(["input","Input","AppInput","ControlInput","InvitationInput"].includes(tag)&&kind==="file")record(node,"file-input","review custom trigger, preview, crop and persistence");
   if(["form","Form","Field","Input","Textarea","Select","DatePicker","SchedulePicker","AppInput","AppTextarea","AppSelect","AppCalendar","ImageUpload","RichTextEditor","MarkdownTextarea","BrazilianPhoneInput","Button","AppButton","ControlButton","ControlInput","ControlTextarea","ControlSelect","InvitationButton","InvitationInput","InvitationSelect","InvitationTextarea"].includes(tag))record(node,"form-component",tag);
   if(["button","input","textarea","select"].includes(tag))record(node,"raw-control",tag+(kind?":"+kind:""));
   if(/^Invitation(Button|Input|Select|Textarea)$/.test(tag))record(node,"protected-invitation-control",tag);
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);return findings;
}
export async function inventory(root){
 const paths=(await walk(root)).filter(p=>/^(app|components|features|shared)\/.*\.[jt]sx$/.test(p));
 const files=[];
 for(const path of paths){
  const findings=inspectFormSource(path,await readFile(join(root,path),"utf8"));
  if(!findings.length)continue;
  const area=path.startsWith("app/dev/ui/")||path.startsWith("components/ui/foundation/")?"foundation":/^app\/(admin|organizador|convidado)\//.exec(path)?.[1]??(path.startsWith("app/")?"public":"shared");
  files.push({path,area,findings});
 }
 const counts={};
 for(const f of files)for(const finding of f.findings)counts[finding.kind]=(counts[finding.kind]??0)+1;
 const rawOutsideUi=files.flatMap(file=>file.path.startsWith("components/ui/")?[]:file.findings.filter(finding=>finding.kind==="raw-control").map(finding=>({path:file.path,...finding})));
 return {schemaVersion:2,rawOutsideUi,method:"TSX AST direct calls and controls; dynamic attributes, aliases, delegated components and runtime validation require manual review",counts,files};
}
// Native time is explicitly approved only through the shared TimePicker.
export function forbiddenNativeDateTime(path,finding){
 return finding.kind==="native-date-time" && !(path==="components/ui/time-picker.tsx" && finding.detail==="time");
}
async function main(){
 const root=resolve(process.argv[2]??"."),out=resolve(process.argv[3]??"test-results/form-migration/inventory.json");
 const result=await inventory(root);
 await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(result,null,2)+"\n");
 console.log("Form migration inventory:",JSON.stringify({files:result.files.length,counts:result.counts}));
 const forbidden=[...result.rawOutsideUi,...result.files.flatMap(f=>f.findings.filter(x=>x.kind==="browser-alert"||forbiddenNativeDateTime(f.path,x)).map(x=>({path:f.path,...x})))];
 if(forbidden.length){console.error("Forbidden raw controls outside components/ui, browser alerts, or unapproved native date/time pickers:",forbidden);process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
