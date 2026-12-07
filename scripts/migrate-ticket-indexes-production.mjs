import {MongoClient} from "mongodb";
// Default: read-only preflight. Apply only after maintenance is verified and backup restored in a separate DB.
const {MONGODB_URI,TICKETING_MIGRATION_DATABASE,TICKETING_MIGRATION_BACKUP_REFERENCE,TICKETING_MAINTENANCE_CONFIRMED,TICKETING_SALES_PAUSED,TICKETING_ISOLATED_TEST_DATABASE}=process.env;
const apply=process.argv.includes("--apply");
if(!MONGODB_URI||!TICKETING_MIGRATION_DATABASE||!/^[a-zA-Z0-9_-]{1,63}$/.test(TICKETING_MIGRATION_DATABASE)||/^(admin|local|config)$/i.test(TICKETING_MIGRATION_DATABASE)||TICKETING_ISOLATED_TEST_DATABASE==="true")throw Error("Explicit production database configuration required");
if(apply&&(process.argv[2]!=="--apply"||process.argv[3]!==TICKETING_MIGRATION_DATABASE||TICKETING_SALES_PAUSED!=="true"||TICKETING_MAINTENANCE_CONFIRMED!=="true"||!TICKETING_MIGRATION_BACKUP_REFERENCE?.trim()))throw Error("Require exact database confirmation, backup reference and verified maintenance");
const client=new MongoClient(MONGODB_URI,{serverSelectionTimeoutMS:15000});
try{
 await client.connect();
 const db=client.db();
 if(db.databaseName!==TICKETING_MIGRATION_DATABASE)throw Error("Database name mismatch");
 const orders=db.collection("eventticketorderdbs"),tickets=db.collection("eventticketdbs");
 const collections=new Set((await db.listCollections({}, {nameOnly:true}).toArray()).map(x=>x.name));
 const hasOrders=collections.has(orders.collectionName),hasTickets=collections.has(tickets.collectionName);
 const pending=hasOrders?await orders.countDocuments({$or:[{status:{$in:["creating","pending","review"]}},{financialReview:true},{refundState:{$in:["requested","submitting","review"]}}]}):0;
 const wrongMode=hasOrders?await orders.countDocuments({mode:{$ne:"production"}}):0;
 if(wrongMode)throw Error("Non-production orders require separate manual reconciliation; do not reinterpret or delete them");
 if(pending)throw Error("Unresolved orders or refunds; complete reconciliation first");
 const indexList=async (c,exists)=>exists?(await c.indexes()).map(i=>({name:i.name,key:i.key,unique:i.unique===true,partial:i.partialFilterExpression??null})):[];
 console.log(JSON.stringify({mode:apply?"apply":"dry-run",orders:hasOrders?await orders.countDocuments():0,tickets:hasTickets?await tickets.countDocuments():0,pending,ordersIndexes:await indexList(orders,hasOrders),ticketsIndexes:await indexList(tickets,hasTickets)}));
 if(apply){
  if(!hasOrders)await db.createCollection(orders.collectionName);
  if(!hasTickets)await db.createCollection(tickets.collectionName);
  await orders.updateMany({checkoutSlot:{$exists:false}},{$set:{checkoutSlot:false}});
  await orders.updateMany({quantity:{$exists:false}},{$set:{quantity:1}});
  await tickets.updateMany({seatNumber:{$exists:false}},{$set:{seatNumber:1}});
  await tickets.createIndex({eventId:1,accountId:1},{name:"free_ticket_per_account",unique:true,partialFilterExpression:{orderId:null}});
  await tickets.createIndex({orderId:1,seatNumber:1},{name:"ticket_order_seat",unique:true,partialFilterExpression:{orderId:{$type:"objectId"}}});
  await orders.createIndex({eventId:1,accountId:1},{name:"one_active_ticket_order",unique:true,partialFilterExpression:{checkoutSlot:true}});
  // Verify unique replacement indexes exist before removing a narrowly matched old constraint.
  const ti=await tickets.indexes(),oi=await orders.indexes();
  if(!ti.some(i=>i.name==="free_ticket_per_account"&&i.unique&&i.partialFilterExpression)||!ti.some(i=>i.name==="ticket_order_seat"&&i.unique&&i.partialFilterExpression)||!oi.some(i=>i.name==="one_active_ticket_order"&&i.unique&&i.partialFilterExpression))throw Error("Replacement constraints not verified");
  for(const c of [tickets,orders])for(const i of await c.indexes())if(i.unique===true&&Object.keys(i.key).length===2&&i.key.eventId===1&&i.key.accountId===1&&!i.partialFilterExpression&&i.name)await c.dropIndex(i.name);
  console.log("Migration complete. Keep sales paused until integration and operational checks pass.");
 }else console.log("Read-only preflight complete. No records or indexes were modified.");
}finally{await client.close();}
