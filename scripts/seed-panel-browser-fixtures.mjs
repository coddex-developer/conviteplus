import {createHash} from "node:crypto";
import {MongoClient,ObjectId} from "mongodb";
const uri=process.env.MONGODB_URI;
if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.ADMIN_USERNAME!=="ci-admin@example.invalid"||process.env.ADMIN_PASSWORD!=="ci-only-admin-fixture-password")throw Error("Isolated CI fixtures required");
const target=new URL(uri);
if(target.protocol!=="mongodb:"||target.hostname!=="127.0.0.1"||target.port!=="27017"||target.pathname!=="/conviteplus_ci_browser"||target.username||target.password)throw Error("Refusing non-local database");
const client=new MongoClient(uri);
try{
 await client.connect();
 const db=client.db(),now=new Date();
 const admin=new ObjectId("65b000000000000000000001"),guest=new ObjectId("65b000000000000000000002");
 await db.collection("userdbs").replaceOne({_id:admin},{_id:admin,role:"admin",login:"ci-admin@example.invalid",name:"Admin CI",active:true,createdAt:now,updatedAt:now},{upsert:true});
 await db.collection("guestaccountdbs").replaceOne({_id:guest},{_id:guest,name:"Convidado CI",phone:"00000000000",email:"ci-guest@example.invalid",emailVerified:true,active:true,emailNotificationsEnabled:false,createdAt:now,updatedAt:now},{upsert:true});
 // Synthetic tokens cannot authenticate against production; inserted only into the disposable database.
 for(const [role,subjectId,letter] of [["admin",admin,"D"],["guest",guest,"E"]]){
  const tokenHash=createHash("sha256").update(letter.repeat(43)).digest("hex");
  await db.collection("sessiondbs").replaceOne({tokenHash},{role,subjectId,tokenHash,expiresAt:new Date(now.getTime()+3600000)},{upsert:true});
 }
 // Private invitation draft for studio/preview screenshots; no billing grant, no public access.
 const draftId=new ObjectId("65b000000000000000000003");
 await db.collection("eventdbs").replaceOne({_id:draftId},{_id:draftId,organizationId:new ObjectId("650000000000000000000004"),eventName:"Convite rascunho CI",image:"/images/logo.png",dateOfEvent:"2030-06-12",timeOfEvent:"16:00",addressOfEvent:"Local de teste",city:"Brasília",state:"DF",published:false,archivedAt:null,ticketingMode:false,allowOpenList:true,allowRsvpChanges:true,allowCompanions:true,maxCompanionsPerGuest:2,invitationVersion:1,invitationDraft:{template:"onda-de-seda",message:"Prévia sintética do convite."},emailNotificationsEnabled:false,createdAt:new Date("2026-01-01T12:00:00Z"),updatedAt:new Date("2026-01-01T12:00:00Z")},{upsert:true});
 console.log("Synthetic admin and guest panel fixtures seeded.");
}finally{await client.close();}
