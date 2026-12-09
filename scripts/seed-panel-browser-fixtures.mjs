import {createHash,createHmac} from "node:crypto";
import {MongoClient,ObjectId} from "mongodb";
const uri=process.env.MONGODB_URI;
if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.ADMIN_USERNAME!=="ci-help@example.invalid"||process.env.ADMIN_PASSWORD!=="ci-only-help-fixture-password"||process.env.JWT_SECRET!=="ci-only-not-a-real-secret-0123456789"||process.env.SETTINGS_ENCRYPTION_KEY!=="ci-only-not-a-real-key-012345678901")throw Error("Isolated CI fixtures required");
const target=new URL(uri);
if(target.protocol!=="mongodb:"||target.hostname!=="127.0.0.1"||target.port!=="27017"||target.pathname!=="/conviteplus_ci_browser"||target.username||target.password)throw Error("Refusing non-local database");
const client=new MongoClient(uri);
try{
 await client.connect();
 const db=client.db(),now=new Date();
 const admin=new ObjectId("650000000000000000000020"),guest=new ObjectId("650000000000000000000021");
 // Share the security suite's identities; do not overwrite its E guest with a second account.
 await db.collection("userdbs").updateOne({_id:admin},{$setOnInsert:{role:"admin",login:"ci-help@example.invalid",name:"CI administrator",active:true,createdAt:now,updatedAt:now}},{upsert:true});
 // E represents a completed profile; F remains incomplete for the onboarding case.
 // Set these fields even after the ticket seed, without replacing either identity.
 await db.collection("guestaccountdbs").updateOne({_id:guest},{$set:{phone:"61999990021",emailNotificationsEnabled:false},$setOnInsert:{name:"CI private guest 21",email:"ci-guest-21@example.invalid",emailVerified:true,active:true,createdAt:now,updatedAt:now}},{upsert:true});
 const mfaVersion="ci-fixture-mfa-version";
 await db.collection("adminmfadbs").updateOne({subjectId:admin},{$setOnInsert:{secretEncrypted:"isolated-fixture-not-used-for-authentication",recoveryHashes:[],version:mfaVersion,lastAcceptedStep:0,enrolledAt:now,lastVerifiedAt:now}},{upsert:true});
 const credentialVersion=createHmac("sha256",process.env.SETTINGS_ENCRYPTION_KEY).update("conviteplus:admin-credentials:v1\0").update(process.env.ADMIN_USERNAME).update("\0").update(process.env.ADMIN_PASSWORD).digest("hex");
 // Synthetic tokens cannot authenticate against production; inserted only into the disposable database.
 for(const [role,subjectId,letter] of [["admin",admin,"D"],["guest",guest,"E"]]){
  const tokenHash=createHash("sha256").update(letter.repeat(43)).digest("hex");
  await db.collection("sessiondbs").replaceOne({tokenHash},{role,subjectId,tokenHash,createdAt:now,authenticatedAt:now,expiresAt:new Date(now.getTime()+3600000),...(role==="admin"?{credentialVersion,mfaVersion}:{})},{upsert:true});
 }
 // Private invitation draft for studio/preview screenshots; no billing grant, no public access.
 const draftId=new ObjectId("65b000000000000000000003");
 await db.collection("eventdbs").replaceOne({_id:draftId},{_id:draftId,organizationId:new ObjectId("650000000000000000000005"),eventName:"Convite rascunho CI",image:"/images/logo.png",dateOfEvent:"2030-06-12",timeOfEvent:"16:00",addressOfEvent:"Local de teste",city:"Brasília",state:"DF",published:false,archivedAt:null,ticketingMode:false,allowOpenList:true,allowRsvpChanges:true,allowCompanions:true,maxCompanionsPerGuest:2,invitationVersion:1,invitationDraft:{template:"onda-de-seda",message:"Prévia sintética do convite."},emailNotificationsEnabled:false,createdAt:new Date("2026-01-01T12:00:00Z"),updatedAt:new Date("2026-01-01T12:00:00Z")},{upsert:true});
 console.log("Synthetic admin and guest panel fixtures seeded.");
}finally{await client.close();}
