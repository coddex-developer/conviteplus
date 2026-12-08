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

  for(const endpoint of ["/api/admin/logs","/api/admin/saude","/api/dashboard/notifications/history","/api/dashboard/email-notifications","/api/atendimento/notificacoes?role=admin"]){
   const noAccess=await anonymous.get(endpoint);expect(noAccess.status()).toBe(401);
   const response=await admin.get(endpoint);expect(response.status()).toBe(200);
   expect(response.headers()["cache-control"]).toBe("private, no-store");
   expect(response.headers()["x-request-id"]).toBeTruthy();
  }
  const history=await admin.get("/api/dashboard/notifications/history?page=0");
  expect((await history.json()).pagination).toEqual(expect.objectContaining({page:1,pageSize:20}));
  const emails=await admin.get("/api/dashboard/email-notifications?page=1001");
  expect((await emails.json()).pagination).toEqual(expect.objectContaining({page:1000,pageSize:20}));
  expect((await admin.get("/api/atendimento/notificacoes?role=organizer")).status()).toBe(401);
  const notices=await admin.get("/api/atendimento/notificacoes?role=admin");
  expect(await notices.json()).toEqual(expect.objectContaining({count:expect.any(Number),notices:expect.any(Array)}));
  const badFilter=await admin.get("/api/admin/logs?organizationId=bad");
  expect(badFilter.status()).toBe(400);expect((await badFilter.json()).code).toBe("INVALID_QUERY");
  const featurePath="/api/admin/funcionalidades";
  const featureInput={key:"individualInvitations",enabled:false,reason:"Synthetic CI feature test"};
  const previous=await db.collection("featureflagdbs").findOne({key:featureInput.key});
  try{
   expect((await anonymous.patch(featurePath,{data:featureInput})).status()).toBe(401);
   expect((await admin.patch(featurePath,{headers:{Origin:"https://example.invalid"},data:featureInput})).status()).toBe(403);
   expect((await admin.patch(featurePath,{data:{...featureInput,extra:true}})).status()).toBe(400);
   const result=await admin.patch(featurePath,{data:featureInput});expect(result.status()).toBe(200);
   const data=await result.json();expect(data.features).toEqual(expect.arrayContaining([expect.objectContaining({key:featureInput.key,enabled:false})]));
   const flag=await db.collection("featureflagdbs").findOne({key:featureInput.key});expect(flag?.enabled).toBe(false);
   expect(await db.collection("auditlogdbs").countDocuments({actorId:actor,resourceId:flag?._id,action:"feature.update"})).toBe(1);
  }finally{
   if(previous)await db.collection("featureflagdbs").replaceOne({key:featureInput.key},previous,{upsert:true});
   else await db.collection("featureflagdbs").deleteOne({key:featureInput.key});
  }
 }finally{
  await db.collection("helparticledbs").deleteOne({slug});
  await db.collection("auditlogdbs").deleteMany({actorId:actor});
  await db.collection("sessiondbs").deleteMany({subjectId:actor});
  await db.collection("userdbs").deleteOne({_id:actor});
  await Promise.all([admin.dispose(),anonymous.dispose(),client.close()]);
 }
});
