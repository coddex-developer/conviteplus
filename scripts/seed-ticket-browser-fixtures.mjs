import {createHash,createHmac} from "node:crypto";
import {MongoClient,ObjectId} from "mongodb";
const uri=process.env.MONGODB_URI;
if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true")throw Error("Isolated CI database required");
const target=new URL(uri);
if(target.protocol!=="mongodb:"||target.hostname!=="127.0.0.1"||target.port!=="27017"||target.pathname!=="/conviteplus_ci_browser"||target.username||target.password)throw Error("Refusing non-local database");
const client=new MongoClient(uri);
try{
 await client.connect();const db=client.db();
 const eventId=new ObjectId("650000000000000000000001"),lotId=new ObjectId("650000000000000000000002"),soldId=new ObjectId("650000000000000000000003"),organizationId=new ObjectId("650000000000000000000004"),now=Date.now();
 const deadline=new Date(now+86400000);
 // These deterministic credentials are only inserted in the disposable local CI database.
 const otherOrganization=new ObjectId("650000000000000000000005");
 await db.collection("organizationdbs").insertMany([{_id:organizationId,name:"CI owner organization",active:true},{_id:otherOrganization,name:"CI other organization",active:true}]);
 for(const [index,org,role,token] of [[6,organizationId,"owner","A"],[7,otherOrganization,"owner","B"],[8,organizationId,"manager","C"]]){
  const userId=new ObjectId("65000000000000000000000"+index);
  await db.collection("userdbs").insertOne({_id:userId,name:"CI "+index,login:"ci-"+index+"@example.invalid",role:"organizer",active:true,emailVerifiedAt:new Date(now)});
  await db.collection("organizationmemberdbs").insertOne({organizationId:org,userId,role,active:true});
  await db.collection("sessiondbs").insertOne({role:"organizer",subjectId:userId,organizationId:org,tokenHash:createHash("sha256").update(token.repeat(43)).digest("hex"),createdAt:new Date(now),authenticatedAt:new Date(now),expiresAt:new Date(now+3600000)});
 }
 const adminId=new ObjectId("650000000000000000000020");
 const credentialVersion=createHmac("sha256",process.env.SETTINGS_ENCRYPTION_KEY).update("conviteplus:admin-credentials:v1\0").update(process.env.ADMIN_USERNAME).update("\0").update(process.env.ADMIN_PASSWORD).digest("hex");
 await db.collection("userdbs").insertOne({_id:adminId,name:"CI administrator",login:process.env.ADMIN_USERNAME,role:"admin",active:true});
 await db.collection("adminmfadbs").insertOne({subjectId:adminId,secretEncrypted:"isolated-fixture-not-used-for-authentication",recoveryHashes:[],version:"ci-fixture-mfa-version",lastAcceptedStep:0,enrolledAt:new Date(now),lastVerifiedAt:new Date(now)});
 await db.collection("sessiondbs").insertOne({role:"admin",subjectId:adminId,tokenHash:createHash("sha256").update("D".repeat(43)).digest("hex"),expiresAt:new Date(now+3600000),createdAt:new Date(now),authenticatedAt:new Date(now),credentialVersion,mfaVersion:"ci-fixture-mfa-version"});
 for(const [index,token] of [[21,"E"],[22,"F"]]){
  const accountId=new ObjectId("6500000000000000000000"+index);
  await db.collection("guestaccountdbs").insertOne({_id:accountId,name:"CI private guest "+index,email:"ci-guest-"+index+"@example.invalid",emailVerified:true,active:true});
  await db.collection("sessiondbs").insertOne({role:"guest",subjectId:accountId,tokenHash:createHash("sha256").update(token.repeat(43)).digest("hex"),expiresAt:new Date(now+3600000),createdAt:new Date(now),authenticatedAt:new Date(now)});
 }
 await db.collection("eventdbs").insertOne({_id:eventId,organizationId,eventName:"Evento CI ConvitePlus",ticketingMode:true,published:true,archivedAt:null,dateOfEvent:"2030-01-01",timeOfEvent:"18:00",addressOfEvent:"Local de teste",city:"Brasília",state:"DF",image:"/images/logo.png",ticketDescription:"Evento sem transações reais.",ticketCategory:"Cursos",rsvpDeadline:null});
 await db.collection("eventticketconfigdbs").insertOne({eventId,enabled:true,publicListing:true,capacity:3,allocated:1,registrationClosesAt:deadline,cancelledAt:null,organizerDisplayName:"Organização CI",publicRules:"Consulte as regras do evento."});
 const common={eventId,organizationId,priceCents:0,status:"active",startsAt:new Date(now-60000),endsAt:deadline};
 await db.collection("eventticketlotdbs").insertMany([{...common,_id:lotId,name:"Cortesia disponível",capacity:2,allocated:0},{...common,_id:soldId,name:"Cortesia encerrada",capacity:1,allocated:1}]);
}finally{await client.close();}
