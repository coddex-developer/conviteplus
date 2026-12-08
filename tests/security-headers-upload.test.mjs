import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
function load(path){
 const src=readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const mod={exports:{}};Function("module","exports",outputText)(mod,mod.exports);return mod.exports;
}
test("CSP enforces host and attribute boundaries while retaining a stricter PPR diagnostic",()=>{
 const {globalSecurityHeaders,reportOnlyCsp,contentSecurityPolicy}=load("lib/security-headers.ts");
 const map=Object.fromEntries(globalSecurityHeaders(true).map(h=>[h.key,h.value]));
 assert.equal(map["Content-Security-Policy-Report-Only"],reportOnlyCsp);
 assert.equal(map["Content-Security-Policy"],contentSecurityPolicy());
 assert.equal(map["X-Content-Type-Options"],"nosniff");
 assert.equal(map["Strict-Transport-Security"],"max-age=31536000");
 assert.match(map["Permissions-Policy"],/camera=\(\)/);
 assert.match(map["Content-Security-Policy"],/script-src-attr 'none'/);
 assert.doesNotMatch(reportOnlyCsp.split(";").find(s=>s.trim().startsWith("script-src ")),/unsafe-inline|unsafe-eval/);
 assert.doesNotMatch(reportOnlyCsp,/report-uri|report-to/);
 assert.match(reportOnlyCsp,/frame-ancestors 'none'/);
 assert.match(contentSecurityPolicy({allowEmbedding:true}),/frame-ancestors 'self'/);
 assert.ok(!globalSecurityHeaders(false).some(h=>h.key==="Strict-Transport-Security"));
 const previous=process.env.SECURITY_CSP_REPORT_ONLY;
 try { process.env.SECURITY_CSP_REPORT_ONLY="true"; const observe=Object.fromEntries(globalSecurityHeaders(true).map(h=>[h.key,h.value])); assert.equal(observe["Content-Security-Policy"],undefined); assert.equal(observe["Content-Security-Policy-Report-Only"],contentSecurityPolicy()); }
 finally { if(previous===undefined)delete process.env.SECURITY_CSP_REPORT_ONLY;else process.env.SECURITY_CSP_REPORT_ONLY=previous; }
});
test("signed image policy binds format and overwrite parameters and verifies the exact asset",()=>{
 const {eventImageUploadParameters,validatedImageUpload}=load("lib/cloudinary-upload-policy.ts");
 const folder="conviteplus/events",id="12345678-abcd-4321-abcd-123456789012",cloud="demo";
 assert.deepEqual(eventImageUploadParameters(folder,id,123),{allowed_formats:"jpg,jpeg,png,webp",folder,overwrite:"false",public_id:id,timestamp:"123"});
 const url="https://res.cloudinary.com/demo/image/upload/v123/"+folder+"/"+id+".jpg";
 const result={secure_url:url,resource_type:"image",public_id:folder+"/"+id,format:"jpg",bytes:1234};
 assert.equal(validatedImageUpload(result,cloud,folder,id),url);
 for(const change of [{resource_type:"raw"},{format:"svg"},{format:"png"},{bytes:0},{bytes:5*1024*1024+1},{bytes:"10"},{public_id:folder+"/other"},{secure_url:url.replace("/demo/","/other/")},{secure_url:url+"?x=1"},{secure_url:url.replace(".jpg",".%6apg")},{secure_url:url.replace("res.cloudinary.com","res.cloudinary.com.evil.invalid")}])assert.equal(validatedImageUpload({...result,...change},cloud,folder,id),null);
});
