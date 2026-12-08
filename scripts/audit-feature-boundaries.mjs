import {readdir,readFile} from "node:fs/promises";
import {resolve,relative,dirname,extname,sep} from "node:path";
import {pathToFileURL} from "node:url";
import ts from "typescript";

// Enforce boundaries in newly introduced modules only. Legacy app/lib/models
// are intentionally outside the scanner until their incremental migration.
const normalized=p=>p.split(sep).join("/");
const clean=p=>p.replace(/\.(?:[cm]?[jt]sx?)$/,"");
function kind(path){
 const parts=path.split("/");
 if(parts[0]==="features"&&parts.length>=2)return {feature:parts[1],layer:parts[2]??"entrypoint"};
 if(parts[0]==="shared")return {feature:null,layer:parts[1]};
 return null;
}
export function boundaryViolation(file,specifier){
 const source=kind(file);
 if(!source)return null;
 const target=specifier.startsWith("@/")?specifier.slice(2):specifier.startsWith(".")?normalized(relative(".",resolve(dirname(file),specifier))):null;
 if(source.layer==="domain"&&(/^(?:next|mongoose|mongodb|server-only|react)(?:\/|$)/.test(specifier)))return "Domain must not depend on framework or persistence";
 if(!target)return null;
 const destination=kind(target);
 if(source.layer==="domain"&&(/^(app|components|models|lib)\//.test(target)||destination&&["server","ui","repository","repositories"].includes(destination.layer)))return "Domain must not import runtime or presentation";
 if(source.layer==="ui"&&(/^models\//.test(target)||destination&&["server","repository","repositories"].includes(destination.layer)))return "UI must not import persistence/server implementation";
 if(!source.feature&&destination?.feature)return "Shared modules must not depend on features";
 if(source.feature&&destination?.feature&&source.feature!==destination.feature&&!/^features\/[^/]+(?:\/index)?$/.test(clean(target)))return "Cross-feature imports must use the public entrypoint";
 return null;
}
export function importSpecifiers(file,source){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
 const result=[];
 function visit(node){
  let expr;
  if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))expr=node.moduleSpecifier;
  else if(ts.isImportEqualsDeclaration(node)&&ts.isExternalModuleReference(node.moduleReference))expr=node.moduleReference.expression;
  else if(ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||ts.isIdentifier(node.expression)&&node.expression.text==="require"))expr=node.arguments[0];
  if(expr&&ts.isStringLiteralLike(expr))result.push(expr.text);
  ts.forEachChild(node,visit);
 }
 visit(ast);
 return result;
}
async function walk(dir){
 const entries=await readdir(dir,{withFileTypes:true}).catch(e=>{if(e.code==="ENOENT")return [];throw e;});
 const files=[];
 for(const entry of entries){
  const path=resolve(dir,entry.name);
  if(entry.isDirectory())files.push(...await walk(path));
  else if(entry.isFile()&&[".ts",".tsx",".js",".jsx",".mjs",".cjs",".mts",".cts"].includes(extname(path)))files.push(path);
 }
 return files;
}
export async function auditBoundaries(){
 const errors=[];
 for(const root of ["features","shared"])for(const path of await walk(root)){
  const file=normalized(relative(".",path));
  for(const specifier of importSpecifiers(file,await readFile(path,"utf8"))){
   const reason=boundaryViolation(file,specifier);
   if(reason)errors.push({file,specifier,reason});
  }
 }
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const errors=await auditBoundaries();
 console.log(JSON.stringify({scope:["features","shared"],errors},null,2));
 if(errors.length)process.exitCode=1;
}
