// AST inventory: report candidates for migration, not proof of runtime coverage.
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
   if(["input","Input","AppInput"].includes(tag)&&["date","datetime-local","time","month","week"].includes(kind))record(node,"native-date-time",kind);
   if(["input","Input","AppInput"].includes(tag)&&kind==="file")record(node,"file-input","review custom trigger, preview, crop and persistence");
   if(["form","Form","Field","Input","Textarea","Select","DatePicker","SchedulePicker","AppInput","AppTextarea","AppSelect","AppCalendar","ImageUpload","RichTextEditor","MarkdownTextarea","BrazilianPhoneInput"].includes(tag))record(node,"form-component",tag);
   if(["input","textarea","select"].includes(tag)&&kind!=="hidden")record(node,"raw-control",tag+(kind?":"+kind:""));
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);return findings;
}
export async function inventory(root){
 const paths=(await walk(root)).filter(p=>/^(app|components)\/.*\.[jt]sx$/.test(p));
 const files=[];
 for(const path of paths){
  const findings=inspectFormSource(path,await readFile(join(root,path),"utf8"));
  if(!findings.length)continue;
  const area=path.startsWith("app/dev/ui/")||path.startsWith("components/ui/foundation/")?"foundation":/^app\/(admin|organizador|convidado)\//.exec(path)?.[1]??(path.startsWith("app/")?"public":"shared");
  files.push({path,area,findings});
 }
 const counts={};
 for(const f of files)for(const finding of f.findings)counts[finding.kind]=(counts[finding.kind]??0)+1;
 return {schemaVersion:1,method:"TSX AST direct calls and controls; dynamic attributes, aliases, delegated components and runtime validation require manual review",counts,files};
}
async function main(){
 const root=resolve(process.argv[2]??"."),out=resolve(process.argv[3]??"test-results/form-migration/inventory.json");
 const result=await inventory(root);
 await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(result,null,2)+"\n");
 console.log("Form migration inventory:",JSON.stringify({files:result.files.length,counts:result.counts}));
 const forbidden=result.files.flatMap(f=>f.findings.filter(x=>x.kind==="browser-alert"||(f.area==="foundation"&&x.kind==="native-date-time")).map(x=>({path:f.path,...x})));
 if(forbidden.length){console.error("Forbidden browser alerts or native dates in foundation:",forbidden);process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
