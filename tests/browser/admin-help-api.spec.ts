import {test,expect} from "@playwright/test";
import {MongoClient,ObjectId} from "mongodb";
import {createHash} from "node:crypto";
const origin="http://127.0.0.1:3100";
test("admin help API rejects invalid requests and atomically audits a valid save",async({playwright},info)=>{
 const uri=process.env.MONGODB_URI;
 if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.ADMIN_USERNAME!=="ci-help@example.invalid")throw Error("Synthetic CI environment required");
 const target=new URL(uri);
 if(target.protocol!=="mongodb:"||target.hostname!=="127.0.0.1"||target.port!=="27017"||target.pathname!=="/conviteplus_ci_browser"||target.username||target.password)throw Error("Non-local database refused");
 const client=new MongoClient(uri);
 await client.connect();
 const db=client.db();
 const actor=new ObjectId();
 const token=(info.project.name==="desktop"?"H":"I").repeat(43);
 const slug="ci-help-"+info.project.name;
 await db.collection("userdbs").insertOne({_id:actor,role:"admin",login:"ci-help@example.invalid",name:"CI Help",active:true});
 await db.collection("sessiondbs").insertOne({role:"admin",subjectId:actor,tokenHash:createHash("sha256").update(token).digest("hex"),expiresAt:new Date(Date.now()+3600000)});
 const anonymous=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}});
 const admin=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin,Cookie:"conviteplus_admin_session="+token}});
 const path="/api/admin/documentacao";
 const article={slug,title:"Artigo de teste",summary:"Resumo sintético do teste",category:"perguntas",body:"Conteúdo de teste sem dados reais.",state:"draft"};
 try{
  const denied=await anonymous.put(path,{data:article});expect(denied.status()).toBe(401);
  const cross=await admin.put(path,{headers:{Origin:"https://example.invalid"},data:article});expect(cross.status()).toBe(403);
  const invalid=await admin.put(path,{data:{...article,extra:true}});expect(invalid.status()).toBe(400);
  expect((await invalid.json()).code).toBe("INVALID_BODY");
  expect(await db.collection("helparticledbs").countDocuments({slug})).toBe(0);
  const saved=await admin.put(path,{data:article});
  expect(saved.status()).toBe(200);expect(await saved.json()).toEqual({saved:true});
  expect(saved.headers()["cache-control"]).toBe("private, no-store");
  expect(saved.headers()["x-request-id"]).toBeTruthy();
  const row=await db.collection("helparticledbs").findOne({slug});expect(row?.title).toBe(article.title);
  expect(await db.collection("auditlogdbs").countDocuments({actorId:actor,resourceId:row?._id,action:"help.draft"})).toBe(1);
 }finally{
  await db.collection("helparticledbs").deleteOne({slug});
  await db.collection("auditlogdbs").deleteMany({actorId:actor});
  await db.collection("sessiondbs").deleteMany({subjectId:actor});
  await db.collection("userdbs").deleteOne({_id:actor});
  await Promise.all([admin.dispose(),anonymous.dispose(),client.close()]);
 }
});
