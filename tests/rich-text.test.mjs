import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import ts from "typescript";
const require=createRequire(import.meta.url);
const cache=new Map();
function load(path){
 if(cache.has(path))return cache.get(path).exports;
 const mod={exports:{}};cache.set(path,mod);
 const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 Function("require","module","exports",output)(name=>name==="@/lib/rich-text/document"?load("lib/rich-text/document.ts"):name==="@/components/ui/rich-text/extensions"?load("components/ui/rich-text/extensions.ts"):require(name),mod,mod.exports);
 return mod.exports;
}
const {plainToRichText,richTextToPlain,validateRichDocument,safeRichLink,safeRichImage,richDocumentSchema}=load("lib/rich-text/document.ts");
const paragraph=text=>({type:"paragraph",content:[{type:"text",text}]});
const doc=(...content)=>({type:"doc",content});
test("rich documents keep formatting and legacy text",()=>{
 const value=doc({type:"heading",attrs:{level:2,textAlign:"center"},content:[{type:"text",text:"Evento",marks:[{type:"bold"}]}]},paragraph("Bem-vindo"));
 assert.deepEqual(validateRichDocument(value),value);
 assert.equal(richTextToPlain(value),"Evento\nBem-vindo");
 assert.equal(richTextToPlain(plainToRichText("Primeira linha\nSegunda linha")),"Primeira linha\nSegunda linha");
});
test("rich JSON rejects scripts, hostile URLs, oversized trees and text",()=>{
 for(const href of ["javascript:alert(1)","data:text/html,x","//example.com","https://a:b@example.com","java\nscript:alert(1)"])assert.equal(safeRichLink(href),null);
 assert.equal(safeRichImage("https://example.com/image.png"),null);
 assert.equal(safeRichImage("https://res.cloudinary.com/demo/image/upload/file.svg"),null);
 assert.equal(validateRichDocument(doc({type:"script",content:[paragraph("x")]})),null);
 assert.equal(validateRichDocument(doc({type:"paragraph",content:[{type:"text",text:"click",marks:[{type:"link",attrs:{href:"javascript:alert(1)"}}]}]})),null);
 assert.equal(validateRichDocument(doc(paragraph("a".repeat(10001)))),null);
 assert.equal(validateRichDocument(doc(...Array.from({length:1600},()=>({type:"paragraph"})))),null);
 assert.equal(richDocumentSchema.safeParse(doc(paragraph("a".repeat(10000)))).success,true);
});
test("unknown attributes are removed, link target and rel are controlled",()=>{
 const value=doc({type:"paragraph",attrs:{onclick:"alert(1)"},content:[{type:"text",text:"link",marks:[{type:"link",attrs:{href:"https://example.org/",target:"_self",onclick:"alert(1)"}}]}]});
 const safe=validateRichDocument(value);
 assert.equal(safe.content[0].attrs,undefined);
 assert.deepEqual(safe.content[0].content[0].marks[0].attrs,{href:"https://example.org/",target:"_blank",rel:"noopener noreferrer"});
});
test("HTML rendering escapes injected text and retains formatting",()=>{
 const {renderRichHTML}=load("lib/rich-text/html.ts");
 const value=doc({type:"paragraph",content:[{type:"text",text:"<img src=x onerror=alert(1)>",marks:[{type:"bold"}]},{type:"text",text:" site",marks:[{type:"link",attrs:{href:"https://example.org/"}}]}]});
 const html=renderRichHTML(value);
 assert.match(html,/<strong>&lt;img/);
 assert.match(html,/rel="noopener noreferrer"/);
 assert.doesNotMatch(html,/<img\s/);
 assert.equal(renderRichHTML(doc({type:"script"})),"");
});

test("rich images reject encoded extensions, nonstandard ports, query transformations and non-image URLs",()=>{
 const base="https://res.cloudinary.com/demo/image/upload/";
 for(const url of [base+"a.%73vg",base+"a.html",base+"a",base+"a.png?format=svg",base+"a.png#fragment","https://res.cloudinary.com:444/demo/image/upload/a.png",base+"a%2f.png"])assert.equal(safeRichImage(url),null,url);
 for(const ext of ["jpg","jpeg","png","webp","gif","avif"])assert.equal(safeRichImage(base+"v123/conviteplus/events/rich-text/a."+ext),base+"v123/conviteplus/events/rich-text/a."+ext);
 const hostile=doc({type:"paragraph",attrs:{textAlign:"left;background:url(javascript:bad)",style:"color:red",onmouseover:"bad"},content:[{type:"text",text:"<svg onload=bad()>"}]});
 const clean=validateRichDocument(hostile);assert.equal(clean.content[0].attrs,undefined);
 assert.match(load("lib/rich-text/html.ts").renderRichHTML(hostile),/&lt;svg/);
});
