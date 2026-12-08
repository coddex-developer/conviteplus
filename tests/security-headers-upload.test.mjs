import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
function load(path){
 const src=readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const mod={exports:{}};Function("module","exports",outputText)(mod,mod.exports);return mod.exports;
}
test("candidate CSP is report-only; no unsafe inline scripts or reporting destination",()=>{
 const {globalSecurityHeaders,reportOnlyCsp}=load("lib/security-headers.ts");
 const map=Object.fromEntries(globalSecurityHeaders(true).map(h=>[h.key,h.value]));
 assert.equal(map["Content-Security-Policy-Report-Only"],reportOnlyCsp);
 assert.equal(map["Content-Security-Policy"],undefined);
 assert.equal(map["X-Content-Type-Options"],"nosniff");
 assert.equal(map["Strict-Transport-Security"],"max-age=31536000");
 assert.match(map["Permissions-Policy"],/camera=\(\)/);
 assert.doesNotMatch(reportOnlyCsp,/unsafe-inline|unsafe-eval|report-uri|report-to/);
 assert.match(reportOnlyCsp,/frame-ancestors 'none'/);
 assert.ok(!globalSecurityHeaders(false).some(h=>h.key==="Strict-Transport-Security"));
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
