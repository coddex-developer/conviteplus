import { test, vi } from "vitest";
import { localImageDataUrlToFile } from "../lib/client-image-upload.ts";
import assert from "node:assert/strict";
import { globalSecurityHeaders, reportOnlyCsp, contentSecurityPolicy } from "../lib/security-headers.ts";
import { eventImageUploadParameters, validatedImageUpload } from "../lib/cloudinary-upload-policy.ts";
test("CSP enforces host and attribute boundaries while retaining a stricter PPR diagnostic",()=>{
 const map=Object.fromEntries(globalSecurityHeaders(true).map(h=>[h.key,h.value]));
 assert.equal(map["Content-Security-Policy-Report-Only"],reportOnlyCsp);
 assert.equal(map["Content-Security-Policy"],contentSecurityPolicy());
 assert.equal(map["X-Content-Type-Options"],"nosniff");
 assert.equal(map["Strict-Transport-Security"],"max-age=31536000");
 assert.match(map["Permissions-Policy"],/camera=\(\)/);
 assert.match(map["Content-Security-Policy"],/script-src-attr 'none'/);
 assert.doesNotMatch(contentSecurityPolicy().split(";").find(s=>s.trim().startsWith("connect-src ")), /(?:data:|blob:)/);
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
 const folder="conviteplus/events",id="12345678-abcd-4321-abcd-123456789012",cloud="demo";
 assert.deepEqual(eventImageUploadParameters(folder,id,123),{allowed_formats:"jpg,jpeg,png,webp",folder,overwrite:"false",public_id:id,timestamp:"123"});
 const url="https://res.cloudinary.com/demo/image/upload/v123/"+folder+"/"+id+".jpg";
 const result={secure_url:url,resource_type:"image",public_id:folder+"/"+id,format:"jpg",bytes:1234};
 assert.equal(validatedImageUpload(result,cloud,folder,id),url);
 for(const change of [{resource_type:"raw"},{format:"svg"},{format:"png"},{bytes:0},{bytes:5*1024*1024+1},{bytes:"10"},{public_id:folder+"/other"},{secure_url:url.replace("/demo/","/other/")},{secure_url:url+"?x=1"},{secure_url:url.replace(".jpg",".%6apg")},{secure_url:url.replace("res.cloudinary.com","res.cloudinary.com.evil.invalid")}])assert.equal(validatedImageUpload({...result,...change},cloud,folder,id),null);
});

test("stored JPEG, PNG and WebP can become upload files without fetch under CSP", async () => {
 const blockedFetch = vi.fn(() => { throw new Error("CSP blocks fetch(data:)"); });
 vi.stubGlobal("fetch", blockedFetch);
 try {
  for (const [format, bytes, extension] of [
   ["jpeg", Buffer.from([255,216,255,224]), "jpg"],
   ["png", Buffer.from([137,80,78,71,13,10,26,10]), "png"],
   ["webp", Buffer.from("RIFF0000WEBP"), "webp"],
  ]) {
   const dataUrl = "data:image/" + format + ";base64," + bytes.toString("base64");
   for (const name of ["convite", "banner"]) {
    const file = localImageDataUrlToFile(dataUrl, name);
    assert.equal(file.name, name + "." + extension);
    assert.equal(file.type, "image/" + format);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
   }
  }
  assert.equal(blockedFetch.mock.calls.length, 0);
 } finally { vi.unstubAllGlobals(); }
});

test("stored image decoding rejects malformed, spoofed, oversized and non-raster data", () => {
 const png = Buffer.from([137,80,78,71,13,10,26,10]).toString("base64");
 const large = Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64");
 for (const value of [
  "https://example.invalid/photo.jpg", "data:image/svg+xml;base64,PHN2Zz4=",
  "data:image/jpeg;base64,", "data:image/jpeg;base64,###=", "data:image/jpeg;base64,abc",
  "data:image/jpeg;base64," + png, "data:image/png;base64," + Buffer.from("<svg/>").toString("base64"),
  "data:image/jpeg;base64," + large,
 ]) assert.throws(() => localImageDataUrlToFile(value, "convite"));
});
