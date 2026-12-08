import {MongoClient} from "mongodb";
// Offline maintenance, never automatic. Use only an isolated sandbox database.
const {MONGODB_URI,TICKETING_MIGRATION_DATABASE,TICKETING_ISOLATED_TEST_DATABASE,TICKETING_SALES_PAUSED,VERCEL_ENV}=process.env;
if(!MONGODB_URI||!TICKETING_MIGRATION_DATABASE||!/^conviteplus[_-](ticket[_-])?(test|sandbox)([_-][a-z0-9]+)?$/i.test(TICKETING_MIGRATION_DATABASE)||TICKETING_ISOLATED_TEST_DATABASE!=="true"||TICKETING_SALES_PAUSED!=="true"||VERCEL_ENV==="production"||process.argv[2]!=="--confirm-sandbox-maintenance")throw Error("Explicit isolated sandbox maintenance required");
const client=new MongoClient(MONGODB_URI);
try{
 await client.connect();
 const db=client.db();
 if(db.databaseName!==TICKETING_MIGRATION_DATABASE)throw Error("Database name mismatch");
 const orders=db.collection("eventticketorderdbs"),tickets=db.collection("eventticketdbs");
 const existing=await db.listCollections({}, {nameOnly:true}).toArray();
 if(!existing.some(c=>c.name===orders.collectionName))await db.createCollection(orders.collectionName);
 if(!existing.some(c=>c.name===tickets.collectionName))await db.createCollection(tickets.collectionName);
 if(await orders.countDocuments({mode:{$ne:"test"}}))throw Error("Non-test orders exist");
 if(await orders.countDocuments({status:{$in:["creating","pending","review"]}}))throw Error("Resolve pending orders before migration");
 await orders.updateMany({checkoutSlot:{$exists:false}},[{$set:{checkoutSlot:{$not:[{$in:["$status",["expired","refunded"]]}]}}}]);
 await orders.updateMany({quantity:{$exists:false}},{$set:{quantity:1}});
 await tickets.updateMany({seatNumber:{$exists:false}},{$set:{seatNumber:1}});
 await tickets.createIndex({eventId:1,accountId:1},{name:"free_ticket_per_account",unique:true,partialFilterExpression:{orderId:null}});
 await tickets.createIndex({orderId:1,seatNumber:1},{name:"ticket_order_seat",unique:true,partialFilterExpression:{orderId:{$type:"objectId"}}});
 await orders.createIndex({eventId:1,accountId:1},{name:"one_active_ticket_order",unique:true,partialFilterExpression:{checkoutSlot:true}});
 // New constraints exist before removing old ones. Re-running is safe.
 for(const c of [tickets,orders]){
  const indexes=await c.indexes();
  for(const i of indexes)if(i.unique===true&&Object.keys(i.key).length===2&&i.key.eventId===1&&i.key.accountId===1&&!i.partialFilterExpression&&i.name)await c.dropIndex(i.name);
 }
 console.log("Sandbox index migration complete. Verify isolated DB and run integration tests before enabling multi.");
}finally{await client.close();}
