import {readFileSync} from "node:fs";
import {MongoClient,ObjectId} from "mongodb";
import {selectedMatrix} from "../tests/fixtures/invitation-matrix.mjs";
const uri=process.env.MONGODB_URI;
if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true") throw Error("Isolated CI database required");
const target=new URL(uri);
if(target.protocol!=="mongodb:"||target.hostname!=="127.0.0.1"||target.port!=="27017"||target.pathname!=="/conviteplus_ci_browser"||target.username||target.password) throw Error("Refusing non-local database");
const fixtures=JSON.parse(readFileSync(new URL("../tests/fixtures/invitation-visual.json",import.meta.url),"utf8"));
fixtures.push(...selectedMatrix());
const client=new MongoClient(uri);
try {
 await client.connect();
 const events=client.db().collection("eventdbs");
 for(const f of fixtures){
  const _id=new ObjectId(f.id);
  await events.replaceOne({_id},{
   _id, organizationId:null, ticketingMode:false, published:f.state!=="unpublished", archivedAt:null,
   eventName:"Celebração de teste — "+f.key, dateOfEvent:"2030-06-12",timeOfEvent:"16:00",
   addressOfEvent:"Jardim de teste",city:"Brasília",state:"DF",image:f.image,
   locationUrl:"",allowOpenList:true,allowCompanions:true,maxCompanionsPerGuest:4,allowRsvpChanges:true,
   rsvpDeadline:f.state==="closed"?new Date("2000-01-01T00:00:00Z"):null,
   invitationVersion:1,invitationPublished:{template:f.template,message:"Uma celebração especial com amigos e família.",...f.design},
  },{upsert:true});
 }
 console.log(fixtures.length+" synthetic invitation fixtures seeded.");
}finally{await client.close();}
