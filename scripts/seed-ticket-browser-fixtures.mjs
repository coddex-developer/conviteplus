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
 await db.collection("eventdbs").insertOne({_id:eventId,organizationId,eventName:"Evento CI ConvitePlus",ticketingMode:true,published:true,archivedAt:null,dateOfEvent:"2030-01-01",timeOfEvent:"18:00",addressOfEvent:"Local de teste",city:"Brasília",state:"DF",image:"/images/logo.png",ticketDescription:"Evento sem transações reais.",ticketCategory:"Cursos",rsvpDeadline:null});
 await db.collection("eventticketconfigdbs").insertOne({eventId,enabled:true,publicListing:true,capacity:3,allocated:1,registrationClosesAt:deadline,cancelledAt:null,organizerDisplayName:"Organização CI",publicRules:"Consulte as regras do evento."});
 const common={eventId,organizationId,priceCents:0,status:"active",startsAt:new Date(now-60000),endsAt:deadline};
 await db.collection("eventticketlotdbs").insertMany([{...common,_id:lotId,name:"Cortesia disponível",capacity:2,allocated:0},{...common,_id:soldId,name:"Cortesia encerrada",capacity:1,allocated:1}]);
}finally{await client.close();}
