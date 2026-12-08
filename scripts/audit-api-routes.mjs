import ts from "typescript";
import {readdir,readFile,mkdir,writeFile} from "node:fs/promises";
import {join,relative,sep} from "node:path";
const verbs=new Set(["GET","HEAD","POST","PUT","PATCH","DELETE","OPTIONS"]);
export function inspectRoute(path,source){
 const ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
 const methods=new Set(),signals=new Set();
 const patterns={auth:/get(?:AdminSession|OrganizerScope|GuestSessionIdentity)|adminAuthorizationError|guestAuthorizationError|organizerAuthorizationError|mayCheckIn|requireAuth|authorize|verifySession/,origin:/sameOrigin|isSameOriginMutation|sec-fetch-site|\.headers\.get\(["']origin/,rate:/allowFinancialAction|allowEmailAuth|rateLimit|RateDB/,schema:/safeParse|\.strict\(|z\.object/,body:/readSmallJson|readBoundedJson|request\.json\(|request\.text\(|formData\(/,audit:/recordAudit|auditLog/,signature:/signature|verifyWebhook|CRON_SECRET|QSTASH/};
 function visit(node){
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==="defineRoute")signals.add("wrapper");
  if((ts.isFunctionDeclaration(node)||ts.isVariableStatement(node))&&node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
   if(ts.isFunctionDeclaration(node)&&node.name&&verbs.has(node.name.text))methods.add(node.name.text);
   if(ts.isVariableStatement(node))for(const decl of node.declarationList.declarations)if(ts.isIdentifier(decl.name)&&verbs.has(decl.name.text))methods.add(decl.name.text);
  }
  if(ts.isExportDeclaration(node)&&node.exportClause&&ts.isNamedExports(node.exportClause))for(const element of node.exportClause.elements)if(verbs.has(element.name.text))methods.add(element.name.text);
  ts.forEachChild(node,visit);
 }
 visit(ast);
 // Lexical indications, NOT proof of authorization or per-method enforcement.
 for(const [key,pattern] of Object.entries(patterns))if(pattern.test(source))signals.add(key);
 return {path,route:"/"+path.replace(/^app\//,"").replace(/\/route\.[jt]sx?$/,""),methods:[...methods].sort(),signals:[...signals].sort(),candidateWrapper:signals.has("wrapper")};
}
async function walk(dir){
 const out=[];
 for(const e of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,e.name);
  if(e.isDirectory())out.push(...await walk(path));
  else if(e.isFile()&&/^route\.[jt]sx?$/.test(e.name))out.push(path);
 }
 return out.sort();
}
const files=await walk("app/api");
const rows=await Promise.all(files.map(async file=>inspectRoute(relative(".",file).split(sep).join("/"),await readFile(file,"utf8"))));
const report={schemaVersion:1,total:rows.length,candidateWrapper:rows.filter(r=>r.candidateWrapper).length,unknownMethods:rows.filter(r=>!r.methods.length).map(r=>r.route),routes:rows};
await mkdir("test-results/api-inventory",{recursive:true});
await writeFile("test-results/api-inventory/inventory.json",JSON.stringify(report,null,2)+"\n");
const table=rows.map(r=>"| "+r.route+" | "+(r.methods.join(", ")||"Revisar exportação")+" | "+["auth","origin","rate","schema","body","audit","signature","wrapper"].map(k=>r.signals.includes(k)?"sinal":"revisar").join(" | ")+" |").join("\n");
await writeFile("test-results/api-inventory/inventory.md","# Inventário API gerado\n\nTotal: "+report.total+". Wrapper detectado: "+report.candidateWrapper+". Sinais estáticos por arquivo, não confirmação de segurança por método; revisar serviços e aliases.\n\n| Rota | Métodos | Auth | Origin | Rate | Schema | Corpo | Auditoria | Assinatura | Wrapper |\n|---|---|---|---|---|---|---|---|---|---|\n"+table+"\n");
console.log(JSON.stringify({total:report.total,candidateWrapper:report.candidateWrapper,unknownMethods:report.unknownMethods}));
if(report.total!==129)throw Error("API route count changed; review and update inventory baseline");
if(report.unknownMethods.length)console.warn("Manual method review required:",report.unknownMethods);
if(report.candidateWrapper<9)throw Error("Expected nine candidate migrations; investigate inventory");
