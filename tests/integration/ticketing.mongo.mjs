import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import {measureBurst,readServerConflicts,conflictDelta} from "../load/ticketing-gate.mjs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import ts from "typescript";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const cache = new Map();
const fakeProvider = new Map();
const stubs = new Map([
  ["lib/ticketing/settings.ts", { ticketValue: async key => process.env[key] ?? (key === "TICKETING_SALES_PAUSED" ? "true" : undefined) }],
  ["lib/mongodb.ts",{default:async()=>mongoose,__esModule:true}],
  ["lib/billing.ts",{isEventPublicationActive:async()=>true}],
  ["lib/admin-settings.ts",{getSmtpSettings:async()=>({enabled:false})}],
  ["lib/email-brand.ts",{resolveBrandOrigin:async()=>null}],
  ["lib/notifications/layout.ts",{renderNotificationEmail:()=>{throw Error("CI must not deliver mail");}}],
  ["lib/smtp.ts",{sendNotificationEmail:async()=>{throw Error("CI must not deliver mail");},isSmtpConfigured:()=>false}],
  ["lib/ticketing/marketplace.ts",{
    marketplaceSettings:()=>({feeBps:0,mode:"test"}),
    sellerCredentials:async()=>({collectorId:"42",accessToken:"mock"}),
    createTestPreference:async order=>({preferenceId:"pref-"+String(order._id),checkoutUrl:"https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id="+String(order._id)}),
    isSellerOwner:async scope=>Boolean(await model("OrganizationMemberDB").exists({...scope,active:true,role:"owner"})),
  }],
  ["lib/mercado-pago.ts",{mercadoPagoRequest:async path=>{
    const payment=fakeProvider.get(path);
    return {ok:Boolean(payment),json:async()=>payment};
  }}],
]);
function load(relative){
  if(stubs.has(relative))return stubs.get(relative);
  if(cache.has(relative))return cache.get(relative).exports;
  const filename=resolve(root,relative);
  const source=readFileSync(filename,"utf8");
  const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const mod={exports:{}};cache.set(relative,mod);
  const lookup=name=>{
    if(name.startsWith("@/"))return load(name.slice(2)+".ts");
    if(name.startsWith("."))return load(resolve(dirname(filename),name+".ts").slice(root.length));
    return require(name);
  };
  Function("require","module","exports",output)(lookup,mod,mod.exports);
  return mod.exports;
}
const model=name=>load("models/"+name+".ts").default;
const id=()=>new mongoose.Types.ObjectId();
const uri=process.env.TICKETING_CI_MONGO_URI;
test("Mongo replica set: concurrent issuance, atomic check-in, terminal release and confirmed refunds",{timeout:120000},async()=>{
  // This suite deliberately refuses remote databases, credentials and existing database names.
  assert.ok(uri,"Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target=new URL(uri);
  assert.equal(target.protocol,"mongodb:");
  assert.equal(target.hostname,"127.0.0.1");
  assert.equal(target.port,"27017");
  assert.equal(target.username,"");assert.equal(target.password,"");
  assert.equal(target.pathname,"/");
  assert.equal(target.searchParams.get("replicaSet"),"rs0");
  for(const key of target.searchParams.keys())assert.ok(["replicaSet","directConnection"].includes(key));
  const dbName="ticketing_ci_"+id();
  process.env.TICKETING_ISOLATED_TEST_DATABASE="true";
  process.env.TICKETING_FREE_ENABLED="true";
  process.env.TICKETING_EXPERIMENTAL="true";
  process.env.TICKETING_EMAIL_TEST_ENABLED="false";
  process.env.TICKETING_RELEASE_TEST_ENABLED="true";
  process.env.TICKETING_MULTI_TEST_ENABLED="true";
  process.env.TICKETING_SALES_PAUSED="false";
  process.env.TICKETING_COUPONS_TEST_ENABLED="true";
  await mongoose.connect(uri,{dbName,serverSelectionTimeoutMS:10000});
  try{
    const names=["SessionDB","TicketWaitlistDB","TicketSellerDB","UserDB","OrganizationDB","EventDB","GuestAccountDB","OrganizationMemberDB","RSVPDB","EventTicketConfigDB","EventTicketLotDB","EventTicketDB","EventTicketOrderDB","TicketGatePermissionDB","TicketMailDB","AuditLogDB","TicketPaymentObservationDB","TicketCouponDB"];
    for(const name of names){const m=model(name);await m.init();await m.createCollection();}
    const Event=model("EventDB"),Account=model("GuestAccountDB"),Member=model("OrganizationMemberDB"),Config=model("EventTicketConfigDB"),Lot=model("EventTicketLotDB"),Ticket=model("EventTicketDB"),Order=model("EventTicketOrderDB"),Observation=model("TicketPaymentObservationDB"),Coupon=model("TicketCouponDB");
    const service=load("lib/ticketing/service.ts"),tokens=load("lib/ticketing/token.ts");
    const {releaseVerifiedTerminalReservation}=load("lib/ticketing/reservation-release.ts");
    const {reconcileTestPayment,startTicketOrder}=load("lib/ticketing/orders.ts");
    const organizationId=id(),userId=id(),foreign={organizationId:id(),userId:id()};
    await model("OrganizationDB").create({_id:organizationId,name:"CI"});
    await Member.create([{organizationId,userId,role:"owner"},{...foreign,role:"owner"}]);
    const accounts=await Account.create(Array.from({length:6},(_,i)=>({email:"ci"+i+"@example.invalid",emailVerified:true})));
    const fixture=async(capacity,priceCents=0)=>{
      const event=await Event.create({organizationId,eventName:"CI",image:"/test",dateOfEvent:"2030-01-01",timeOfEvent:"18:00",addressOfEvent:"CI",city:"CI",state:"DF",ticketingMode:true,published:true});
      await Config.create({eventId:event._id,capacity,registrationClosesAt:new Date(Date.now()+86400000),enabled:true});
      const lot=await Lot.create({eventId:event._id,organizationId,name:"CI",priceCents,capacity,startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+3600000),status:"active"});
      return {eventId:event._id,lotId:lot._id};
    };
    const free=await fixture(1);
    const race=await Promise.allSettled(accounts.map(a=>service.issueFreeTicket(String(free.eventId),String(a._id),String(free.lotId))));
    const wins=race.filter(x=>x.status==="fulfilled");
    assert.equal(wins.length,1);assert.equal((await Config.findOne({eventId:free.eventId})).allocated,1);
    assert.equal((await Lot.findById(free.lotId)).allocated,1);
    assert.equal(await Ticket.countDocuments({eventId:free.eventId,status:"issued"}),1);
    const token=wins[0].value.token;
    // An old subscription suspension must not invalidate a ticket already issued.
    await Event.updateOne({_id:free.eventId},{$set:{published:false,billingGrant:{kind:"monthly",chargeId:id(),peoplePerEvent:1,status:"expired"}}});
    await assert.rejects(service.checkInTicket(String(free.eventId),token,foreign));
    const scans=await Promise.allSettled([1,2].map(()=>service.checkInTicket(String(free.eventId),token,{organizationId,userId})));
    assert.equal(scans.filter(x=>x.status==="fulfilled").length,1);
    assert.equal(await Ticket.countDocuments({eventId:free.eventId,status:"used"}),1);
    const {setTicketPublicationPaused}=load("lib/ticketing/publication.ts");
    const paused = await fixture(3);
    const issuedBeforePause = await service.issueFreeTicket(String(paused.eventId), String(accounts[0]._id), String(paused.lotId));
    assert.equal(await setTicketPublicationPaused(paused.eventId, foreign, true), false);
    assert.equal(await setTicketPublicationPaused(paused.eventId, {organizationId,userId}, true), true);
    assert.equal(await setTicketPublicationPaused(paused.eventId, {organizationId,userId}, true), true);
    assert.equal(await model("AuditLogDB").countDocuments({resourceId:paused.eventId,action:"ticket.event.unpublish"}),1);
    await assert.rejects(service.issueFreeTicket(String(paused.eventId), String(accounts[1]._id), String(paused.lotId)), error => error.code === "REGISTRATION_UNAVAILABLE");
    assert.equal(await Ticket.countDocuments({eventId:paused.eventId}),1);
    assert.ok(await service.checkInTicket(String(paused.eventId),issuedBeforePause.token,{organizationId,userId}));
    assert.equal(await setTicketPublicationPaused(paused.eventId, {organizationId,userId}, false), true);
    assert.ok(await service.issueFreeTicket(String(paused.eventId), String(accounts[1]._id), String(paused.lotId)));

    const gate=await fixture(1);
    const staff=await model("UserDB").create({role:"organizer",login:"gate-ci@example.invalid",name:"Portaria CI",emailVerifiedAt:new Date()});
    const gateGrant=model("TicketGatePermissionDB");
    const gateScope={organizationId,userId:staff._id};
    const gateTicket=await service.issueFreeTicket(String(gate.eventId),String(accounts[3]._id),String(gate.lotId));
    await assert.rejects(service.checkInTicket(String(gate.eventId),gateTicket.token,gateScope),e=>e.code==="FORBIDDEN");
    await gateGrant.create({eventId:gate.eventId,organizationId,userId:staff._id,grantedBy:userId,active:true,standalone:true});
    await gateGrant.updateOne({eventId:gate.eventId,userId:staff._id},{$set:{active:false}});
    await assert.rejects(service.checkInTicket(String(gate.eventId),gateTicket.token,gateScope),e=>e.code==="FORBIDDEN");
    await gateGrant.updateOne({eventId:gate.eventId,userId:staff._id},{$set:{active:true}});
    assert.ok(await service.checkInTicket(String(gate.eventId),gateTicket.token,gateScope));
    const ended=await fixture(1);
    const endedTicket=await service.issueFreeTicket(String(ended.eventId),String(accounts[4]._id),String(ended.lotId));
    await Event.updateOne({_id:ended.eventId},{$set:{ticketEndsAt:new Date(Date.now()-60000).toISOString()}});
    await assert.rejects(service.checkInTicket(String(ended.eventId),endedTicket.token,{organizationId,userId}),e=>e.code==="ENTRY_DEADLINE_PASSED");
    await assert.rejects(service.recoverTicket(String(ended.eventId),String(accounts[4]._id)),e=>e.code==="ENTRY_DEADLINE_PASSED");
    const second=await fixture(2);
    const sameAccount=await Promise.allSettled([1,2].map(()=>service.issueFreeTicket(String(second.eventId),String(accounts[0]._id),String(second.lotId))));
    assert.equal(sameAccount.filter(x=>x.status==="fulfilled").length,1);
    await service.cancelFreeTicket(String(second.eventId),String(accounts[0]._id));
    assert.equal((await Config.findOne({eventId:second.eventId})).allocated,0);
    assert.equal((await Lot.findById(second.lotId)).allocated,0);

    const paidFixture=async(status="reserved")=>{
      const scope=await fixture(2,5000), orderId=id(), ticketIds=[id(),id()], accountId=accounts[1]._id;
      const coupon=await Coupon.create({...scope,organizationId,code:"TEST20",bps:2000,maxUses:5,uses:1,expiresAt:new Date(Date.now()+3600000)});
      const order=await Order.create({_id:orderId,...scope,organizationId,accountId,ticketId:ticketIds[0],ticketIds,quantity:2,unitPriceCents:4000,listPriceCents:5000,couponId:coupon._id,collectorId:"42",grossCents:8000,feeCents:0,status:status==="issued"?"approved":"pending",preferenceId:"ci-pref",expiresAt:new Date(Date.now()-172800000)});
      await Ticket.create(ticketIds.map((_id,i)=>({_id,...scope,accountId,orderId,seatNumber:i+1,status,tokenHash:tokens.hashTicketToken(tokens.createTicketToken())})));
      await Config.updateOne({eventId:scope.eventId},{$set:{allocated:2}});
      await Lot.updateOne({_id:scope.lotId},{$set:{allocated:2}});
      return {...scope,orderId,couponId:coupon._id,order};
    };
    const abandoned=await paidFixture();
    await Observation.create({_id:"123",orderId:abandoned.orderId,organizationId,mode:"test",status:"rejected",grossCents:8000,refundedCents:0,providerUpdatedAt:new Date(),issue:"none"});
    assert.equal(await releaseVerifiedTerminalReservation(String(abandoned.orderId),["123"]),false);
    await Order.updateOne({_id:abandoned.orderId},{$set:{emptySearchVerifiedAt:new Date(Date.now()-960000)}});
    const releases=await Promise.all([1,2].map(()=>releaseVerifiedTerminalReservation(String(abandoned.orderId),["123"])));
    assert.equal(releases.filter(Boolean).length,1);
    assert.equal((await Config.findOne({eventId:abandoned.eventId})).allocated,0);
    assert.equal((await Lot.findById(abandoned.lotId)).allocated,0);
    assert.equal((await Coupon.findById(abandoned.couponId)).uses,0);
    assert.equal((await Order.findById(abandoned.orderId)).status,"expired");
    const late={id:123,collector_id:42,external_reference:String(abandoned.orderId),live_mode:false,currency_id:"BRL",transaction_amount:80,transaction_amount_refunded:0,status:"approved",date_last_updated:new Date(Date.now()+1000).toISOString(),date_approved:new Date().toISOString()};
    fakeProvider.set("/v1/payments/123",late);
    assert.equal(await reconcileTestPayment(String(abandoned.orderId),"123"),true);
    assert.equal((await Order.findById(abandoned.orderId)).reviewReason,"released_reservation_payment");
    assert.equal(await Ticket.countDocuments({orderId:abandoned.orderId,status:"issued"}),0);

    const refund=await paidFixture("issued");
    await Order.updateOne({_id:refund.orderId},{$set:{paymentId:"456",refundState:"submitting",financialReview:true,reviewReason:"refund_pending"}});
    fakeProvider.set("/v1/payments/456",{...late,id:456,external_reference:String(refund.orderId),status:"refunded",transaction_amount_refunded:40});
    assert.equal(await reconcileTestPayment(String(refund.orderId),"456"),true);
    assert.equal((await Order.findById(refund.orderId)).reviewReason,"partial_refund");
    assert.equal((await Config.findOne({eventId:refund.eventId})).allocated,2);
    fakeProvider.set("/v1/payments/456",{...fakeProvider.get("/v1/payments/456"),transaction_amount_refunded:80,date_last_updated:new Date(Date.now()+2000).toISOString()});
    await Promise.all([1,2].map(()=>reconcileTestPayment(String(refund.orderId),"456")));
    const settled=await Order.findById(refund.orderId);
    assert.equal(settled.refundState,"confirmed");
    assert.equal(settled.checkoutSlot,false);
    assert.equal((await Config.findOne({eventId:refund.eventId})).allocated,0);
    assert.equal((await Lot.findById(refund.lotId)).allocated,0);
    assert.equal((await Coupon.findById(refund.couponId)).uses,0);


    // A paid cart spanning lots reserves and refunds each seat in the correct lot.
    const cart=await fixture(4,5000);
    const courtesy=await Lot.create({eventId:cart.eventId,organizationId,name:"Courtesy",priceCents:0,capacity:2,startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+3600000),status:"active"});
    const cartLines=[{lotId:String(cart.lotId),quantity:1,expectedPriceCents:5000},{lotId:String(courtesy._id),quantity:1,expectedPriceCents:0}];
    const buyer=String(accounts[2]._id);
    await Config.updateOne({eventId:cart.eventId},{$set:{publicationPausedAt:new Date()}});
    await assert.rejects(startTicketOrder(String(cart.eventId),buyer,cartLines),error=>error.code==="EVENT_UNAVAILABLE");
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,0);
    assert.equal(await Order.countDocuments({eventId:cart.eventId}),0);
    await Config.updateOne({eventId:cart.eventId},{$set:{publicationPausedAt:null}});
    await assert.rejects(startTicketOrder(String(cart.eventId),buyer,[{...cartLines[0],expectedPriceCents:4999},cartLines[1]]));
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,0);
    assert.equal(await Order.countDocuments({eventId:cart.eventId}),0);
    await Config.updateOne({eventId:cart.eventId},{$set:{maxPerBuyer:1}});
    await assert.rejects(startTicketOrder(String(cart.eventId),buyer,cartLines),e=>e.code==="BUYER_LIMIT");
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,0);
    await Config.updateOne({eventId:cart.eventId},{$set:{maxPerBuyer:3}});
    const checkout=await startTicketOrder(String(cart.eventId),buyer,cartLines);
    const cartOrder=await Order.findOne({eventId:cart.eventId,accountId:buyer});
    assert.equal(cartOrder.grossCents,5000);
    assert.equal(cartOrder.lineItems.length,2);
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,2);
    assert.equal((await Lot.findById(cart.lotId)).allocated,1);
    assert.equal((await Lot.findById(courtesy._id)).allocated,1);
    const resumed=await startTicketOrder(String(cart.eventId),buyer,[...cartLines].reverse());
    assert.equal(resumed.checkoutUrl,checkout.checkoutUrl);
    const payment={id:900,collector_id:42,external_reference:String(cartOrder._id),live_mode:false,currency_id:"BRL",transaction_amount:50,transaction_amount_refunded:0,status:"approved",date_last_updated:new Date().toISOString(),date_approved:new Date().toISOString()};
    fakeProvider.set("/v1/payments/900",payment);
    assert.equal(await reconcileTestPayment(String(cartOrder._id),"900"),true);
    assert.equal(await Ticket.countDocuments({orderId:cartOrder._id,status:"issued"}),2);
    assert.equal((await Order.findById(cartOrder._id)).checkoutSlot,false);
    await assert.rejects(startTicketOrder(String(cart.eventId),buyer,cartLines));
    await Lot.updateOne({_id:cart.lotId},{$set:{maxPerBuyer:1}});
    await assert.rejects(startTicketOrder(String(cart.eventId),buyer,[cartLines[0]]),e=>e.code==="BUYER_LIMIT");
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,2);
    await Lot.updateOne({_id:cart.lotId},{$set:{maxPerBuyer:2}});
    await startTicketOrder(String(cart.eventId),buyer,[cartLines[0]]);
    assert.equal(await Order.countDocuments({eventId:cart.eventId}),2);
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,3);
    fakeProvider.set("/v1/payments/900",{...payment,status:"refunded",transaction_amount_refunded:50,date_last_updated:new Date(Date.now()+2000).toISOString()});
    await Promise.all([1,2].map(()=>reconcileTestPayment(String(cartOrder._id),"900")));
    assert.equal((await Config.findOne({eventId:cart.eventId})).allocated,1);
    assert.equal((await Lot.findById(cart.lotId)).allocated,1);
    assert.equal((await Lot.findById(courtesy._id)).allocated,0);
    assert.equal((await Order.findById(cartOrder._id)).refundState,"confirmed");

    process.env.TICKETING_REFUNDS_TEST_ENABLED="true";
    process.env.TICKETING_AUTO_REFUNDS_TEST_ENABLED="true";
    const {cancelTicketEvent,processCancelledEventRefund}=load("lib/ticketing/event-cancellation.ts");
    const {durableRefundAuthorizationFilter}=load("lib/financial-mfa-policy.ts");
    const used=await paidFixture("issued");
    await Ticket.updateOne({orderId:used.orderId},{$set:{status:"used",checkedInAt:new Date()}});
    // This domain entry point receives the scoped proof produced by the HTTP guard.
    // The separate organizer-financial-mfa Mongo suite exercises its actual issuance and rotation.
    const verifiedAt=new Date(),financialProof={subjectId:String(userId),organizationId:String(organizationId),sessionId:String(id()),factorVersion:"f".repeat(64),verifiedAt,verifiedUntil:new Date(verifiedAt.getTime()+900000)};
    assert.equal(await cancelTicketEvent(String(used.eventId),{organizationId,userId},"Cancelamento de teste",true),false,"new cancellation cannot create a legacy authorization without financial MFA");
    assert.equal(await cancelTicketEvent(String(used.eventId),{organizationId,userId},"Cancelamento de teste " + "a".repeat(350),true,financialProof),true);
    const cancellation=await Config.findOne({eventId:used.eventId}).lean();
    assert.equal(cancellation.autoRefundsAuthorizationVersion,2);
    assert.equal(cancellation.autoRefundsMfaVersion,financialProof.factorVersion);
    assert.equal(String(cancellation.autoRefundsMfaSessionId),financialProof.sessionId);
    assert.equal(cancellation.autoRefundsMfaVerifiedAt.getTime(),verifiedAt.getTime());
    assert.equal(await processCancelledEventRefund(String(used.eventId),{organizationId,userId}),"review");
    assert.equal((await Order.findById(used.orderId)).reviewReason,"refund_used_ticket");
    assert.equal((await Config.findOne({eventId:used.eventId})).allocated,2);
    assert.equal(await processCancelledEventRefund(String(used.eventId),{organizationId,userId}),"empty");

    // A newly introduced proof requirement must not silently revoke durable, already authorized refunds.
    const historicAt=new Date(Date.now()-7*86400000);
    const authorizations=await Config.create([
      {eventId:id(),capacity:1,registrationClosesAt:new Date(),cancelledAt:historicAt,autoRefundsAuthorizedAt:historicAt,autoRefundsAuthorizedBy:userId},
      {eventId:id(),capacity:1,registrationClosesAt:new Date(),cancelledAt:historicAt,autoRefundsAuthorizedAt:historicAt,autoRefundsAuthorizedBy:userId,autoRefundsAuthorizationVersion:2},
      {eventId:id(),capacity:1,registrationClosesAt:new Date(),cancelledAt:historicAt,autoRefundsAuthorizedAt:historicAt,autoRefundsAuthorizedBy:userId,autoRefundsAuthorizationVersion:2,autoRefundsMfaVersion:financialProof.factorVersion,autoRefundsMfaSessionId:financialProof.sessionId,autoRefundsMfaVerifiedAt:new Date(historicAt.getTime()-900000)},
      {eventId:id(),capacity:1,registrationClosesAt:new Date(),cancelledAt:historicAt,autoRefundsAuthorizedAt:historicAt,autoRefundsAuthorizedBy:userId,autoRefundsAuthorizationVersion:2,autoRefundsMfaVersion:financialProof.factorVersion,autoRefundsMfaSessionId:financialProof.sessionId,autoRefundsMfaVerifiedAt:new Date(historicAt.getTime()+1)},
      {eventId:id(),capacity:1,registrationClosesAt:new Date(),cancelledAt:historicAt,autoRefundsAuthorizedAt:historicAt,autoRefundsAuthorizedBy:userId,autoRefundsAuthorizationVersion:2,autoRefundsMfaVersion:financialProof.factorVersion,autoRefundsMfaSessionId:financialProof.sessionId,autoRefundsMfaVerifiedAt:new Date(historicAt.getTime()-30000)},
    ]);
    const eligible=await Config.find({_id:{$in:authorizations.map(row=>row._id)},...durableRefundAuthorizationFilter()}).select("_id").lean();
    assert.deepEqual(eligible.map(row=>String(row._id)).sort(),[String(authorizations[0]._id),String(authorizations[4]._id)].sort(),"legacy consent remains valid; v2 needs fresh MFA at authorization time, not at each subsequent worker run");
    assert.equal(authorizations[0].autoRefundsAuthorizationVersion,undefined,"hydration must never manufacture an MFA claim for a legacy record");

    // Bounded concurrency in a disposable replica set, never in production.
    const loadEvent=await fixture(8);
    const contenders=await Account.create(Array.from({length:24},(_,i)=>({email:"load"+i+"@example.invalid",emailVerified:true})));
    const beforeIssue=await readServerConflicts(mongoose.connection.db);
    const issuance=await measureBurst(contenders.map(a=>()=>service.issueFreeTicket(String(loadEvent.eventId),String(a._id),String(loadEvent.lotId))));
    const afterIssue=await readServerConflicts(mongoose.connection.db);
    const admitted=issuance.results.filter(x=>x.status==="fulfilled");
    assert.equal(admitted.length,8);
    assert.equal((await Config.findOne({eventId:loadEvent.eventId})).allocated,8);
    assert.equal((await Lot.findById(loadEvent.lotId)).allocated,8);
    const beforeScan=await readServerConflicts(mongoose.connection.db);
    const loadScans=await measureBurst(admitted.flatMap(x=>[1,2].map(()=>()=>service.checkInTicket(String(loadEvent.eventId),x.value.token,{organizationId,userId}))));
    const afterScan=await readServerConflicts(mongoose.connection.db);
    const report={
      schemaVersion:1,environment:"dedicated local MongoDB replica set",method:"one concurrent burst per operation; service latency, not HTTP; nearest-rank percentiles",
      issuance:{...issuance.metrics,...conflictDelta(beforeIssue,afterIssue,issuance.metrics.attempts)},
      checkIn:{...loadScans.metrics,...conflictDelta(beforeScan,afterScan,loadScans.metrics.attempts)},
      expected:{capacity:8,issuanceAttempts:24,checkInAttempts:16},
      observed:{issued:admitted.length,used:await Ticket.countDocuments({eventId:loadEvent.eventId,status:"used"})}
    };
    mkdirSync("test-results/load",{recursive:true});
    writeFileSync("test-results/load/ticketing-gate.json",JSON.stringify(report,null,2)+"\n");
    console.log("Ticketing load baseline:",JSON.stringify(report));
    assert.equal(loadScans.metrics.success,8);
    assert.equal(report.observed.used,8);
    assert.equal(issuance.metrics.unexpected,0);
    assert.equal(loadScans.metrics.unexpected,0);

    const Session=model("SessionDB");
    const {revokeSubjectSessions,readSession}=load("lib/session.ts");
    const {createHash}=require("node:crypto");
    const raw="a".repeat(43),other="b".repeat(43),sameOtherRole="c".repeat(43);
    const hash=token=>createHash("sha256").update(token).digest("hex");
    await Session.create([{role:"organizer",subjectId:userId,organizationId,tokenHash:hash(raw),expiresAt:new Date(Date.now()+3600000)},{role:"organizer",subjectId:foreign.userId,organizationId:foreign.organizationId,tokenHash:hash(other),expiresAt:new Date(Date.now()+3600000)},{role:"admin",subjectId:userId,tokenHash:hash(sameOtherRole),expiresAt:new Date(Date.now()+3600000)}]);
    const cookies=token=>({get:()=>({value:token})});
    assert.ok(await readSession(cookies(raw),"organizer"));
    assert.equal((await revokeSubjectSessions("organizer",userId)).deletedCount,1);
    assert.equal(await readSession(cookies(raw),"organizer"),null);
    assert.ok(await readSession(cookies(other),"organizer"));
    assert.ok(await readSession(cookies(sameOtherRole),"admin"));

    const {sweepEventChangeMail,sweepEventReminderMail,sweepPostEventReport}=load("lib/ticketing/mail-worker.ts");
    const tz=load("lib/timezone.ts"),Mail=model("TicketMailDB");
    const upcoming=await fixture(2),future=new Date(Date.now()+12*3600000);
    const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(future).map(x=>[x.type,x.value]));
    await Event.updateOne({_id:upcoming.eventId},{$set:{dateOfEvent:tz.dateStringInTimeZone(tz.DEFAULT_TIME_ZONE,future),timeOfEvent:parts.hour+":"+parts.minute}});
    await service.issueFreeTicket(String(upcoming.eventId),String(accounts[0]._id),String(upcoming.lotId));
    process.env.TICKETING_EMAIL_TEST_ENABLED="true";
    await Config.updateOne({eventId:upcoming.eventId},{$set:{detailsRevision:1,changeNoticePending:true}});
    assert.equal(await sweepEventChangeMail(),1);
    await sweepEventChangeMail();
    assert.equal(await Mail.countDocuments({eventId:upcoming.eventId,kind:"event_changed"}),1);
    assert.equal(await sweepEventReminderMail(),1);
    await Config.updateOne({eventId:upcoming.eventId},{$set:{nextReminderSweepAt:null}});
    await sweepEventReminderMail();
    assert.equal(await Mail.countDocuments({eventId:upcoming.eventId,kind:"event_reminder"}),1);
    await Event.updateOne({_id:upcoming.eventId},{$set:{ticketEndsAt:new Date(Date.now()-60000).toISOString()}});
    await Config.updateOne({eventId:upcoming.eventId},{$set:{registrationClosesAt:new Date(Date.now()-60000)}});
    assert.equal(await sweepPostEventReport(),true);
    await sweepPostEventReport();
    assert.equal(await Mail.countDocuments({eventId:upcoming.eventId,kind:"post_event_report"}),1);
    process.env.TICKETING_EMAIL_TEST_ENABLED="false";
  }finally{
    if(mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
