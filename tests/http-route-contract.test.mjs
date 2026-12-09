import { test } from "vitest";
import assert from "node:assert/strict";
import {defineRoute,RouteError,readBoundedJson} from "../shared/http/route.mjs";

const origin="https://example.invalid";
const req=(body="{}",headers={},method="POST")=>new Request(origin+"/api/example",{method,headers:{"content-type":"application/json",origin,...headers},...(method==="GET"||method==="HEAD"?{}:{body})});
const schema={safeParse(value){return value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===1&&typeof value.name==="string"?{success:true,data:value}:{success:false};}};
const route=(overrides={})=>defineRoute({method:"POST",authorize:async()=>({subject:"actor-1"}),rateLimit:async()=>true,schema,execute:async({input})=>({saved:input.name}),...overrides});
test("private mutation validates and executes in security order",async()=>{
 const calls=[];
 const handler=route({authorize:async()=>{calls.push("auth");return {subject:"actor-1"};},rateLimit:async()=>{calls.push("limit");return true;},schema:{safeParse(value){calls.push("schema");return schema.safeParse(value);}},execute:async({input})=>{calls.push("execute");return {saved:input.name};}});
 const response=await handler(req('{"name":"ok"}'));
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{saved:"ok"});
 assert.deepEqual(calls,["auth","limit","schema","execute"]);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.match(response.headers.get("x-request-id"),/^[a-f0-9-]{36}$/);
});
test("unauthenticated, forbidden, cross-origin and limited requests cannot execute",async()=>{
 let writes=0;
 const execute=async()=>{writes++;return {};};
 const cases=[
  [route({authorize:async()=>null,execute}),req(),401,"UNAUTHENTICATED"],
  [route({authorize:async()=>{throw new RouteError("FORBIDDEN");},execute}),req(),403,"FORBIDDEN"],
  [route({execute}),req("{}",{origin:"https://other.invalid"}),403,"INVALID_ORIGIN"],
  [route({execute}),req("{}",{"sec-fetch-site":"cross-site"}),403,"INVALID_ORIGIN"],
  [route({rateLimit:async()=>false,execute}),req(),429,"RATE_LIMITED"],
 ];
 for(const [handler,request,status,code] of cases){const response=await handler(request);assert.equal(response.status,status);const body=await response.json();assert.equal(body.code,code);assert.equal(body.requestId,response.headers.get("x-request-id"));}
 assert.equal(writes,0);
});
test("body bounds, content type and unknown fields fail closed",async()=>{
 for(const [request,status] of [[req('{"name":"too long"}'),413],[req("{}",{"content-type":"text/plain"}),415],[req("{"),400],[req('{"name":"a","extra":1}'),400]]){
  const handler=route();
  const response=await (status===413?route({maxBytes:8}):handler)(request);
  assert.equal(response.status,status);
 }
 await assert.rejects(readBoundedJson(req("{}",{"content-length":"99"}),8),e=>e.code==="BODY_TOO_LARGE");
});
test("method mismatch and unexpected exceptions expose no internal details",async()=>{
 const wrong=await route()(req("",{},"GET"));
 assert.equal(wrong.status,405);assert.equal(wrong.headers.get("allow"),"POST");
 const failure=await route({execute:async()=>{throw new Error("private database details");}})(req('{"name":"ok"}'));
 assert.equal(failure.status,500);
 const body=await failure.json();
 assert.equal(body.code,"INTERNAL");
 assert.ok(!JSON.stringify(body).includes("private database details"));
});
test("private mutations cannot omit schema, authorization or rate limit",()=>{
 for(const overrides of [{schema:null},{authorize:null},{rateLimit:null},{maxBytes:0}])assert.throws(()=>route(overrides),TypeError);
});

test("loopback origin normalization is restricted to isolated CI",async()=>{
 const {isSameOriginMutation}=await import("../shared/http/route.mjs");
 const saved={isolated:process.env.TICKETING_ISOLATED_TEST_DATABASE,vercel:process.env.VERCEL};
 const request=(origin,extra={})=>new Request("http://localhost:3100/api/example",{method:"POST",headers:{origin,...extra}});
 try{
  delete process.env.TICKETING_ISOLATED_TEST_DATABASE;delete process.env.VERCEL;
  assert.equal(isSameOriginMutation(request("http://127.0.0.1:3100")),false);
  process.env.TICKETING_ISOLATED_TEST_DATABASE="true";
  assert.equal(isSameOriginMutation(request("http://127.0.0.1:3100")),true);
  assert.equal(isSameOriginMutation(request("http://127.0.0.1:3101")),false);
  assert.equal(isSameOriginMutation(request("https://evil.invalid",{"x-forwarded-host":"evil.invalid"})),false);
  assert.equal(isSameOriginMutation(request("http://127.0.0.1:3100",{"sec-fetch-site":"cross-site"})),false);
  process.env.VERCEL="1";
  assert.equal(isSameOriginMutation(request("http://127.0.0.1:3100")),false);
 }finally{
  for(const [key,value] of [["TICKETING_ISOLATED_TEST_DATABASE",saved.isolated],["VERCEL",saved.vercel]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
});

test("bodyless delete requires same-origin and refuses supplied content",async()=>{
 let writes=0;
 const handler=defineRoute({method:"DELETE",bodyMode:"none",authorize:async()=>({subject:"actor"}),rateLimit:async()=>true,execute:async()=>({cleared:++writes})});
 assert.equal((await handler(new Request(origin+"/api/example",{method:"DELETE",headers:{origin:"https://other.invalid"}}))).status,403);
 assert.equal((await handler(req("{}",{},"DELETE"))).status,400);
 const response=await handler(new Request(origin+"/api/example",{method:"DELETE",headers:{origin}}));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{cleared:1});
 assert.throws(()=>route({bodyMode:"none"}),TypeError);
});

test("bodyless DELETE accepts an empty stream but refuses a nonempty stream",async()=>{
 let writes=0;
 const handler=defineRoute({method:"DELETE",bodyMode:"none",authorize:async()=>({subject:"actor"}),rateLimit:async()=>true,execute:async()=>({cleared:++writes})});
 const make=chunks=>new Request(origin+"/api/example",{method:"DELETE",headers:{origin},duplex:"half",body:new ReadableStream({start(controller){for(const chunk of chunks)controller.enqueue(new Uint8Array(chunk));controller.close();}})});
 assert.equal((await handler(make([[],[]]))).status,200);
 assert.equal((await handler(make([[1]]))).status,400);
 assert.equal(writes,1);
});
