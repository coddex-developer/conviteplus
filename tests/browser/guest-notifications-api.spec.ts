import {test,expect} from "@playwright/test";
import {MongoClient,ObjectId} from "mongodb";
import {createHash} from "node:crypto";
const origin="http://127.0.0.1:3100";
test("guest notification API isolates two accounts and accepts bodyless deletion",async({playwright},info)=>{
 const uri=process.env.MONGODB_URI;
 if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true")throw Error("Isolated CI required");
 const url=new URL(uri);
 if(url.protocol!=="mongodb:"||url.hostname!=="127.0.0.1"||url.port!=="27017"||url.pathname!=="/conviteplus_ci_browser"||url.username||url.password)throw Error("Non-local database refused");
 const client=new MongoClient(uri);await client.connect();
 const db=client.db(),a=new ObjectId(),b=new ObjectId(),na=new ObjectId(),nb=new ObjectId(),now=new Date();
 const tokenA=(info.project.name==="desktop"?"J":"K").repeat(43),tokenB=(info.project.name==="desktop"?"L":"M").repeat(43);
 const make=(token:string)=>playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin,Cookie:"conviteplus_guest_session="+token}});
 const owner=await make(tokenA),other=await make(tokenB);
 const anonymous=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}});
 const path="/api/guest/notifications";
 try{
  await db.collection("guestaccountdbs").insertMany([{_id:a,name:"CI guest A",active:true},{_id:b,name:"CI guest B",active:true}]);
  await db.collection("sessiondbs").insertMany([{subjectId:a,token:tokenA},{subjectId:b,token:tokenB}].map(({subjectId,token})=>({role:"guest",subjectId,tokenHash:createHash("sha256").update(token).digest("hex"),expiresAt:new Date(Date.now()+3600000)})));
  await db.collection("participationrequestdbs").insertMany([{_id:na,accountId:a,eventId:new ObjectId("650000000000000000000001"),status:"approved",updatedAt:now,guestReadAt:null,guestDismissedAt:null},{_id:nb,accountId:b,eventId:new ObjectId("650000000000000000000001"),status:"approved",updatedAt:now,guestReadAt:null,guestDismissedAt:null}]);
  expect((await anonymous.get(path)).status()).toBe(401);
  const first=await owner.get(path);expect(first.status()).toBe(200);
  expect((await first.json()).notifications.map((x:{_id:string})=>x._id)).toEqual([String(na)]);
  const cross=await owner.patch(path,{headers:{Origin:"https://example.invalid"},data:{ids:[String(na)]}});expect(cross.status()).toBe(403);
  const invalid=await owner.patch(path,{data:{ids:[String(na)],extra:true}});expect(invalid.status()).toBe(400);
  const mark=await owner.patch(path,{data:{ids:[String(na),String(nb)]}});expect(mark.status()).toBe(200);expect(await mark.json()).toEqual({markedRead:1});
  expect((await db.collection("participationrequestdbs").findOne({_id:nb}))?.guestReadAt).toBeNull();
  expect((await owner.delete(path,{headers:{Origin:"https://example.invalid"}})).status()).toBe(403);
  const cleared=await owner.delete(path);expect(cleared.status()).toBe(200);expect(await cleared.json()).toEqual({cleared:1});
  const otherRead=await other.get(path);expect(otherRead.status()).toBe(200);expect((await otherRead.json()).notifications.map((x:{_id:string})=>x._id)).toEqual([String(nb)]);
  const dash=await owner.get("/api/guest/dashboard");expect(dash.status()).toBe(200);expect((await dash.json()).account.name).toBe("CI guest A");
 }finally{
  await db.collection("participationrequestdbs").deleteMany({_id:{$in:[na,nb]}});
  await db.collection("sessiondbs").deleteMany({subjectId:{$in:[a,b]}});
  await db.collection("guestaccountdbs").deleteMany({_id:{$in:[a,b]}});
  await Promise.all([owner.dispose(),other.dispose(),anonymous.dispose(),client.close()]);
 }
});
