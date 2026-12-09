import { contractTestDependencies } from "./helpers/api-contract.mjs";
import * as httpContract from "../shared/http/route.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test, vi, beforeEach, afterEach } from "vitest";

const require = createRequire(import.meta.url);
const imports = {
  "lib/ticketing/token-format.ts":()=>import("@/lib/ticketing/token-format"),
  "lib/ticketing/token.ts":()=>import("@/lib/ticketing/token"),
  "app/api/guest/events/[id]/ticket/route.ts":()=>import("@/app/api/guest/events/[id]/ticket/route"),
  "lib/ticketing/lot-rules.ts":()=>import("@/lib/ticketing/lot-rules"),
  "lib/ticketing/qr.ts":()=>import("@/lib/ticketing/qr"),
  "lib/ticketing/service.ts":()=>import("@/lib/ticketing/service"),
  "lib/ticketing/holder.ts":()=>import("@/lib/ticketing/holder"),
  "lib/ticketing/scan-rate.ts":()=>import("@/lib/ticketing/scan-rate"),
  "lib/ticketing/payment-verification.ts":()=>import("@/lib/ticketing/payment-verification"),
  "lib/ticketing/marketplace-mode.ts":()=>import("@/lib/ticketing/marketplace-mode"),
  "lib/ticketing/creation-rules.ts":()=>import("@/lib/ticketing/creation-rules"),
  "lib/ticketing/csv.ts":()=>import("@/lib/ticketing/csv"),
  "lib/ticketing/lot-sequence-rules.ts":()=>import("@/lib/ticketing/lot-sequence-rules"),
  "lib/ticketing/order-seats.ts":()=>import("@/lib/ticketing/order-seats"),
  "lib/ticketing/coupon-rules.ts":()=>import("@/lib/ticketing/coupon-rules"),
  "lib/ticketing/public-destination.ts":()=>import("@/lib/ticketing/public-destination"),
  "lib/ticketing/reservation-evidence.ts":()=>import("@/lib/ticketing/reservation-evidence"),
  "lib/ticketing/refund-state.ts":()=>import("@/lib/ticketing/refund-state"),
  "lib/ticketing/cart-rules.ts":()=>import("@/lib/ticketing/cart-rules"),
};
const mockNames=["@/shared/http/contract","@/shared/http/route","@/lib/ticketing/token-format","@/lib/mongodb","@/lib/guest-auth","@/lib/ticketing/service","mongoose","@/lib/db-transaction","@/lib/billing","@/lib/audit","@/models/EventDB","@/models/EventTicketConfigDB","@/models/EventTicketLotDB","@/models/EventTicketOrderDB","@/models/OrganizationMemberDB","@/models/GuestAccountDB","@/models/UserDB","@/models/RSVPDB","@/models/EventTicketDB","@/lib/ticketing/marketplace-mode","@/lib/ticketing/gate-permission","@/lib/ticketing/lot-sequence","@/lib/ticketing/holder","@/lib/ticketing/notices","@/lib/ticketing/token","@/models/TicketScanRateDB","@/lib/ticketing/order-seats","@/lib/ticketing/settings"];
beforeEach(()=>{
  vi.doMock("@/shared/http/contract",()=>contractTestDependencies());
  vi.doMock("@/shared/http/route",()=>httpContract);
  vi.doMock("@/lib/ticketing/settings",()=>({ticketValue:async key=>process.env[key]??(key==="TICKETING_SALES_PAUSED"?"true":undefined)}));
});
afterEach(()=>{
  for(const name of mockNames)vi.doUnmock(name);
  vi.resetModules();
});
async function load(path,deps={}){
  for(const [name,value] of Object.entries(deps)){
    const resolved=name.startsWith("./")?"@/lib/ticketing/"+name.slice(2):name;
    vi.doMock(resolved,()=>name.startsWith("@/models/")||name==="@/lib/mongodb"?{default:value}:value);
  }
  // Native imports of the production module; mocks are confined to each test.
  return imports[path]();
}
test("ticket credentials are unique, canonical and stored only as hashes", async()=> {
  const { createTicketToken, hashTicketToken, isTicketToken } = await load("lib/ticketing/token.ts", {});
  const tokens = Array.from({ length: 100 }, createTicketToken);
  assert.equal(new Set(tokens).size, 100);
  for (const token of tokens) {
    assert.equal(isTicketToken(token), true);
    assert.equal(token.length, 43);
    assert.ok(token.startsWith("CP1_"));
    assert.match(hashTicketToken(token), /^[0-9a-f]{64}$/);
    assert.notEqual(hashTicketToken(token), token);
    assert.equal(hashTicketToken(token), hashTicketToken(token));
  }
  for (const bad of [null, "", "x".repeat(42), "x".repeat(44), "x".repeat(43), tokens[0] + "=", "A".repeat(43), "https://example.com", "CP1_" + "x".repeat(39)]) {
    assert.equal(isTicketToken(bad), false);
    assert.throws(() => hashTicketToken(bad));
  }
});
test("ticket issuing is unreachable when the experimental environment flag is off", async () => {
  const old = process.env.TICKETING_EXPERIMENTAL;
  delete process.env.TICKETING_EXPERIMENTAL;
  try {
    const unreachable = () => { throw new Error("disabled feature accessed a dependency"); };
    const { POST } = await load("app/api/guest/events/[id]/ticket/route.ts", {
      "@/lib/mongodb": unreachable,
      "@/lib/guest-auth": { getGuestSessionIdentity: unreachable, guestAuthorizationError: unreachable },
      "@/lib/ticketing/service": { issueFreeTicket: unreachable, recoverTicket: unreachable, cancelFreeTicket: unreachable, TicketError: class extends Error {} },
    });
    assert.equal((await POST(new Request("https://example.invalid/api/guest/events/507f1f77bcf86cd799439013/ticket", { method: "POST" }), {})).status, 404);
  } finally {
    if (old === undefined) delete process.env.TICKETING_EXPERIMENTAL;
    else process.env.TICKETING_EXPERIMENTAL = old;
  }
});

test("lot prices use exact BRL cents and reject ambiguous formatting", async()=> {
  const { parseBrlCents } = await load("lib/ticketing/lot-rules.ts");
  assert.equal(parseBrlCents("0"), 0);
  assert.equal(parseBrlCents("19,99"), 1999);
  assert.equal(parseBrlCents("12.3"), 1230);
  for (const bad of ["-1", "1.234,56", "1.001", "1e3", "NaN", "1000000"]) assert.equal(parseBrlCents(bad), null);
});
test("lot rules enforce whole seat counts and valid sale windows", async()=> {
  const { validateLotDraft } = await load("lib/ticketing/lot-rules.ts");
  const now = new Date("2026-12-06T00:00:00Z");
  const base = { name: "Cortesia", priceCents: 0, capacity: 10, startsAt: "2026-12-07T00:00:00Z", endsAt: "2026-12-07T03:00:00Z" };
  assert.equal(validateLotDraft(base, now)?.priceCents, 0);
  assert.equal(validateLotDraft({ ...base, capacity: 1.5 }, now), null);
  assert.equal(validateLotDraft({ ...base, priceCents: -1 }, now), null);
  assert.equal(validateLotDraft({ ...base, endsAt: base.startsAt }, now), null);
  assert.equal(validateLotDraft({ ...base, endsAt: "2026-12-05T00:00:00Z" }, now), null);
});

test("QR version 3-L matches independent byte-mode mask-zero reference", async()=> {
  const { ticketQr } = await load("lib/ticketing/qr.ts");
  const { createHash } = require("node:crypto");
  const matrix = ticketQr("A".repeat(43));
  assert.equal(matrix.length, 29);
  assert.ok(matrix.every(row => row.length === 29));
  assert.equal(createHash("sha256").update(matrix.flat().map(x => x ? "1" : "0").join("")).digest("hex"), "b9c763bc182ca0de6563a186200b1f7b9e02d1becccf39ef41a812d5d8742c4b");
});

test("courtesy admission cutoff must not precede the end of registration", async()=> {
  const { validateLotDraft } = await load("lib/ticketing/lot-rules.ts");
  const now = new Date("2026-12-06T00:00:00Z");
  const base = { name: "Cortesia", priceCents: 0, capacity: 10, startsAt: "2026-12-07T00:00:00Z", endsAt: "2026-12-07T03:00:00Z" };
  assert.equal(validateLotDraft(base, now)?.entryClosesAt, null);
  assert.equal(validateLotDraft({ ...base, entryClosesAt: "2026-12-07T02:00:00Z" }, now), null);
  assert.equal(validateLotDraft({ ...base, entryClosesAt: "2026-12-07T04:00:00Z" }, now)?.entryClosesAt.toISOString(), "2026-12-07T04:00:00.000Z");
});

test("check-in only admits a matching, unexpired, approved ticket once", async () => {
  const { ObjectId } = require("mongodb");
  const eventId = new ObjectId(), otherEventId = new ObjectId(), organizationId = new ObjectId(), userId = new ObjectId(), accountId = new ObjectId(), lotId = new ObjectId(), ticketId = new ObjectId(), orderId = new ObjectId();
  const tokenModule = await load("lib/ticketing/token.ts", {});
  const token = tokenModule.createTicketToken();
  const original = { _id: ticketId, accountId, lotId, eventId, seatNumber: 2, status: "issued", tokenExpiresAt: new Date(Date.now() + 60000), orderId: null };
  let ticket = { ...original }, owner = true, paid = false, orderApproved = false, enabled = true, entryClosesAt = null, audits = 0, mutations = 0;
  const scope = { organizationId, userId };
  const auditActions = []; let identityReads = 0;
  const chain = value => ({ session: async () => value, select() { return this; } });
  const same = (a, b) => String(a) === String(b);
  const service = await load("lib/ticketing/service.ts", {
    "mongoose": { Types: { ObjectId } },
    "@/lib/db-transaction": { withDbTransaction: async work => work({}) },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/audit": { recordAudit: async entry => { audits++; auditActions.push(entry.action); } },
    "@/models/EventDB": { findOneAndUpdate: async filter => same(filter.organizationId, organizationId) && filter.ticketingMode === true ? { _id: filter._id } : null },
    "@/models/EventTicketConfigDB": { exists: () => chain(enabled) },
    "@/models/EventTicketLotDB": { findOne: filter => chain(same(filter._id, lotId) && same(filter.eventId, eventId) && same(filter.organizationId, organizationId) ? { name: "Lote da tarde", priceCents: paid ? 5000 : 0, entryClosesAt } : null) },
    "@/models/EventTicketOrderDB": { exists: filter => chain(orderApproved && filter.status === "approved" && filter.mode === "test" && same(filter._id, orderId) && filter.$or?.some(row=>same(row.ticketId??row.ticketIds,ticketId)) && same(filter.accountId, accountId) && same(filter.eventId, eventId) && same(filter.organizationId, organizationId) && filter.$or?.some(row=>same(row.lotId,lotId)&&row.grossCents===5000)) },
    "@/models/OrganizationMemberDB": { exists: () => chain(owner) },
    "@/models/UserDB": { findOne: filter => { assert.equal(String(filter._id), String(userId)); assert.equal(filter.role, "organizer"); return chain({ name: "Equipe da entrada" }); } },
    "@/models/GuestAccountDB": { findOne: filter => { identityReads++; assert.equal(String(filter._id), String(accountId)); return chain({ name: "Titular confirmado" }); }, updateOne: async (filter, update, options) => {
      assert.equal(String(filter._id), String(accountId)); assert.equal(filter.emailVerified, true); assert.deepEqual(filter.active, { $ne: false });
      assert.deepEqual(update, { $inc: { privacyGuard: 1 } }); assert.ok(options.session); return { matchedCount: 1 };
    } },
    "@/models/RSVPDB": {},
    "@/models/EventTicketDB": {
      findOne: filter => chain(same(filter.eventId, ticket.eventId) && filter.tokenHash === tokenModule.hashTicketToken(token) ? ticket : null),
      findOneAndUpdate: async (filter, update) => {
        assert.ok(same(filter.eventId, eventId));
        if (ticket.status !== filter.status || !(ticket.tokenExpiresAt > filter.tokenExpiresAt.$gt)) return null;
        mutations++; ticket = { ...ticket, ...update.$set }; return ticket;
      },
    },
    "./marketplace-mode": { ticketMarketplaceMode: () => "test" },
    "./gate-permission": {mayCheckIn:async()=>owner},
    "./lot-sequence": {lotSequenceAllows:async()=>true},
    "./notices":{queueTicketNotice:async()=>{},queueOrderNotice:async()=>{}},
  });
  const scan = (event = eventId, value = token) => service.checkInTicket(String(event), value, scope);
  const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);
  await rejects(scan(otherEventId), "INVALID_TICKET");
  await rejects(scan(eventId, "https://example.com"), "INVALID_TICKET");
  await rejects(scan(eventId, tokenModule.createTicketToken()), "INVALID_TICKET");
  owner = false; await rejects(scan(), "FORBIDDEN"); owner = true;
  enabled = false; await rejects(scan(), "EVENT_UNAVAILABLE"); enabled = true;
  ticket = { ...original, status: "cancelled" }; await rejects(scan(), "TICKET_CANCELLED");
  ticket = { ...original, status: "reserved" }; await rejects(scan(), "TICKET_NOT_APPROVED");
  ticket = { ...original, tokenExpiresAt: new Date(0) }; await rejects(scan(), "TICKET_CODE_EXPIRED");
  ticket = { ...original, tokenExpiresAt: null }; await rejects(scan(), "TICKET_CODE_EXPIRED");
  ticket = { ...original }; entryClosesAt = new Date(0); await rejects(scan(), "ENTRY_DEADLINE_PASSED"); entryClosesAt = null;
  paid = true; ticket = { ...original, orderId }; await rejects(scan(), "TICKET_NOT_APPROVED");
  assert.equal(mutations, 0); assert.equal(audits, 0); assert.equal(identityReads, 0, "refused or foreign tokens never expose holder data");
  orderApproved = true;
  const result = await scan();
  assert.equal(result.id, String(ticketId)); assert.ok(result.checkedInAt instanceof Date);
  assert.deepEqual(result.admission, { holderName: "Titular confirmado", lotName: "Lote da tarde", ticketNumber: 2, checkedInAt: result.checkedInAt.toISOString(), checkedInBy: "Equipe da entrada" });
  await assert.rejects(scan(), error => error.code === "TICKET_ALREADY_USED" && assert.deepEqual(error.admission, result.admission) === undefined);
  assert.equal(mutations, 1); assert.equal(audits, 1);
  assert.deepEqual(auditActions, ["ticket.check_in"]);
  ticket = { ...original, orderId };
  await service.checkInTicket(String(eventId), token, scope, "manual");
  assert.deepEqual(auditActions, ["ticket.check_in", "ticket.check_in.manual"]);
});
test("scanner rate bucket is shared across events and denies excess attempts", async () => {
  const buckets = new Map();
  const model = { findOneAndUpdate: async ({ _id }, update) => {
    const count = (buckets.get(_id) ?? 0) + update.$inc.count;
    buckets.set(_id, count); return { count };
  } };
  const { allowTicketScan, CHECK_IN_LIMIT_PER_MINUTE } = await load("lib/ticketing/scan-rate.ts", { "@/models/TicketScanRateDB": model });
  for (let i = 0; i < CHECK_IN_LIMIT_PER_MINUTE; i++) assert.equal(await allowTicketScan("org", "owner", 0), true);
  assert.equal(await allowTicketScan("org", "owner", 0), false);
  assert.equal(await allowTicketScan("org", "other", 0), true);
  assert.equal(await allowTicketScan("org", "owner", 60_000), true);
});
test("versioned QR format rejects whitespace and links", async()=> {
  const format = await load("lib/ticketing/token-format.ts");
  const { createTicketToken } = await load("lib/ticketing/token.ts", {});
  const token = createTicketToken();
  for (const bad of [token + "\n", " " + token, token + " ", "https://conviteplus.com/" + token, "A".repeat(43)]) assert.equal(format.isTicketTokenFormat(bad), false);
});

test("provider payment verification binds exact cents, seller, order, currency and test mode", async()=> {
  const { verifyPayment, exactCents } = await load("lib/ticketing/payment-verification.ts",{});
  const expected = { orderId: "abc", collectorId: "42", grossCents: 1999, paymentId: "123" };
  const payment = { id: 123, collector_id: 42, external_reference: "abc", live_mode: false, currency_id: "BRL", transaction_amount: 19.99, transaction_amount_refunded: 0, status: "approved", date_last_updated: "2026-12-06T10:00:00Z", date_approved: "2026-12-06T09:59:00Z" };
  assert.equal(exactCents(19.99), 1999);
  for (const value of [NaN, Infinity, -1, 1.001, "19.99"]) assert.equal(exactCents(value), null);
  assert.equal(verifyPayment(payment, expected)?.amountMatches, true);
  assert.equal(verifyPayment({ ...payment, transaction_amount: 1 }, expected)?.amountMatches, false);
  for (const change of [{ id: 456 }, { collector_id: 43 }, { external_reference: "other" }, { live_mode: true }, { currency_id: "USD" }, { transaction_amount_refunded: 100 }, { date_last_updated: "invalid" }, { status: "unknown" }]) assert.equal(verifyPayment({ ...payment, ...change }, expected), null);
  assert.equal(verifyPayment({ ...payment, transaction_amount_refunded: 2 }, expected)?.refundedCents, 200);
  assert.equal(verifyPayment({ ...payment, date_approved: null }, expected)?.approvedAt, null);
});


test("ticket studio enforces capacity, valid sale periods and review acceptance", async()=> {
  const { checkTicketDraft, validTicketReview } = await load("lib/ticketing/creation-rules.ts");
  const now = new Date("2026-12-06T12:00:00Z");
  const closes = "2026-12-10T23:00:00Z";
  const lot = { capacity: 50, priceCents: 0, startsAt: "2026-12-06T13:00:00Z", endsAt: "2026-12-10T22:00:00Z", entryClosesAt: "2026-12-11T03:00:00Z", status: "draft" };
  assert.equal(checkTicketDraft(100, closes, [lot, { ...lot, priceCents: 2500 }], now), null);
  assert.equal(checkTicketDraft(99, closes, [lot, lot], now), "CAPACITY_EXCEEDED");
  assert.equal(checkTicketDraft(100, closes, [], now), "NO_LOTS");
  assert.equal(checkTicketDraft(100, closes, [{ ...lot, endsAt: "2026-12-11T00:00:00Z" }], now), "INVALID_LOT");
  assert.equal(checkTicketDraft(100, closes, [{ ...lot, entryClosesAt: "2026-12-10T21:00:00Z" }], now), "INVALID_LOT");
  assert.equal(checkTicketDraft(100, closes, [{ ...lot, priceCents: 1.5 }], now), "INVALID_LOT");
  assert.equal(checkTicketDraft(100, closes, [{ ...lot, priceCents: 100000000 }], now), "INVALID_LOT");
  assert.equal(checkTicketDraft(100, "2026-12-05T00:00:00Z", [lot], now), "INVALID_CONFIG");
  const review = { accepted: true, version: 1, organizerDisplayName: "Organizador", publicRules: "Apresente o ingresso na portaria.", configUpdatedAt: now.toISOString() };
  assert.equal(validTicketReview(review)?.organizerDisplayName, "Organizador");
  assert.equal(validTicketReview(review)?.ticketAppearance, "classic");
  assert.equal(validTicketReview({...review,ticketAppearance:"festival"})?.ticketAppearance, "festival");
  assert.equal(validTicketReview({...review,ticketAppearance:"invalid"}), null);
  assert.equal(validTicketReview({...review,other:"invalid"}), null);
  assert.equal(validTicketReview({ ...review, accepted: false }), null);
  assert.equal(validTicketReview({ ...review, version: 0 }), null);
  assert.equal(validTicketReview({ ...review, publicRules: "" }), null);
  assert.equal(validTicketReview({ ...review, configUpdatedAt: "invalid" }), null);
});

test("settlement fields are not invented and invalid amounts stay unknown", async()=> {
 const {verifyPayment}=await load("lib/ticketing/payment-verification.ts",{});
 const e={orderId:"abc",collectorId:"42",grossCents:10000,paymentId:"123"};
 const p={id:123,collector_id:42,external_reference:"abc",live_mode:false,currency_id:"BRL",transaction_amount:100,transaction_amount_refunded:0,status:"approved",date_last_updated:"2026-12-06T10:00:00Z"};
 assert.equal(verifyPayment(p,e)?.netCents,null);
 assert.equal(verifyPayment(p,e)?.releaseStatus,"unknown");
 assert.equal(verifyPayment({...p,transaction_details:{net_received_amount:87},fee_details:[{type:"mercadopago_fee",fee_payer:"collector",amount:5}],money_release_status:"released"},e)?.netCents,8700);
 assert.equal(verifyPayment({...p,fee_details:[{type:"mercadopago_fee",fee_payer:"collector",amount:5}]},e)?.providerFeeCents,500);
 assert.equal(verifyPayment({...p,transaction_details:{net_received_amount:101}},e)?.netCents,null);
 assert.equal(verifyPayment({...p,money_release_status:"unexpected"},e)?.releaseStatus,"unknown");
});

test("financial CSV neutralizes formula injection and quotes cells",async()=>{
 const {csvCell,csvLine}=await load("lib/ticketing/csv.ts");
 assert.equal(csvCell("=1+1"),"\"'=1+1\"");
 assert.equal(csvCell("  @SUM(A1)"),"\"'  @SUM(A1)\"");
 assert.equal(csvCell('a"b'),'"a""b"');
 assert.equal(csvLine([null,123]),'"";"123"\r\n');
});

test("local QR decoder reads ConvitePlus credentials without a remote service",async()=>{
 const {createTicketToken}=await load("lib/ticketing/token.ts",{});const {ticketQr}=await load("lib/ticketing/qr.ts");const decode=require("jsqr");const token=createTicketToken(),matrix=ticketQr(token),scale=8,margin=4,size=(matrix.length+2*margin)*scale;const rgba=new Uint8ClampedArray(size*size*4).fill(255);
 for(let y=0;y<matrix.length;y++)for(let x=0;x<matrix.length;x++)if(matrix[y][x])for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=(((y+margin)*scale+dy)*size+(x+margin)*scale+dx)*4;rgba[i]=rgba[i+1]=rgba[i+2]=0;}
 assert.equal(decode(rgba,size,size)?.data,token);
});

test("sequential lots only open after all predecessors are exhausted or ended",async()=>{
 const {sequenceOpen}=await load("lib/ticketing/lot-sequence-rules.ts");const now=new Date("2026-12-06T12:00:00Z");const previous={_id:"a",status:"active",endsAt:"2026-12-07T12:00:00Z",capacity:10,allocated:9};const next={...previous,_id:"b",predecessorLotId:"a"};const rows=new Map([["a",previous],["b",next]]);assert.equal(sequenceOpen(next,rows,now),false);previous.allocated=10;assert.equal(sequenceOpen(next,rows,now),true);previous.predecessorLotId="b";assert.equal(sequenceOpen(next,rows,now),false);assert.equal(sequenceOpen({...next,predecessorLotId:"missing"},rows,now),false);
});

test("multiple tickets enforce integer quantity, exact total and unique order seats",async()=>{const {ticketQuantity,ticketTotal,orderSeatIds}=await load("lib/ticketing/order-seats.ts");assert.equal(ticketQuantity(10),10);for(const bad of [0,11,1.5,"2",null])assert.equal(ticketQuantity(bad),null);assert.equal(ticketTotal(1999,3),5997);assert.equal(ticketTotal(99999999,2),null);assert.deepEqual(orderSeatIds({ticketId:"a",ticketIds:["a","b"],quantity:2}),["a","b"]);assert.throws(()=>orderSeatIds({ticketId:"a",ticketIds:["a","a"],quantity:2}));assert.deepEqual(orderSeatIds({ticketId:"a"}),["a"]);});

test("coupon normalizes code and calculates discounts in integer cents",async()=>{const {couponCode,discountedUnitPrice}=await load("lib/ticketing/coupon-rules.ts");assert.equal(couponCode(" verão "),null);assert.equal(couponCode(" vip10 "),"VIP10");assert.equal(discountedUnitPrice(1999,1000),1800);assert.equal(discountedUnitPrice(1,9000),1);assert.equal(discountedUnitPrice(1000,10000),null);});

test("transferred holder no longer matches the original account",async()=>{const {holderFilter,currentHolder}=await load("lib/ticketing/holder.ts");assert.equal(currentHolder({accountId:"buyer"}),"buyer");assert.equal(currentHolder({accountId:"buyer",holderAccountId:"recipient"}),"recipient");assert.deepEqual(holderFilter("buyer"),{$or:[{holderAccountId:"buyer"},{holderAccountId:null,accountId:"buyer"}]});});


test("legacy public links redirect only to active or cancelled ticket events, never to drafts or traditional invites", async () => {
  const flags = ["TICKETING_EXPERIMENTAL", "TICKETING_FREE_ENABLED"];
  const previous = flags.map(key => process.env[key]);
  const id = "507f1f77bcf86cd799439013";
  let event = { published: true }, config = { enabled: true }, active = true, connections = 0;
  const query = value => ({ select: () => ({ lean: async () => value }) });
  const { publicTicketDestination } = await load("lib/ticketing/public-destination.ts", {
    "@/lib/mongodb": async () => { connections++; },
    "@/models/EventDB": { findOne: filter => { assert.deepEqual(filter, { _id: id, published: true, archivedAt: null, ticketingMode: true }); return query(event); } },
    "@/models/EventTicketConfigDB": { findOne: filter => { assert.deepEqual(filter, { eventId: id }); return query(config); } },
    "@/lib/billing": { isEventPublicationActive: async () => active },
  });
  try {
    flags.forEach(key => { process.env[key] = "false"; });
    assert.equal(await publicTicketDestination(id), null);
    assert.equal(connections, 0);
    flags.forEach(key => { process.env[key] = "true"; });
    process.env.TICKETING_FREE_ENABLED="false"; // disabling free tickets does not disable paid public pages
    assert.equal(await publicTicketDestination("invalid"), null);
    assert.equal(connections, 0);
    assert.equal(await publicTicketDestination(id), "/ingressos/" + id);
    config = { enabled: false, cancelledAt: new Date() };
    assert.equal(await publicTicketDestination(id), "/ingressos/" + id);
    config = { enabled: false };
    assert.equal(await publicTicketDestination(id), null);
    config = { enabled: true };
    active = false;
    assert.equal(await publicTicketDestination(id), "/ingressos/" + id); // independent of invitation subscriptions
    active = true; event = null;
    assert.equal(await publicTicketDestination(id), null);
  } finally {
    flags.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
});

test("reservation release requires a complete unique search, terminal observations and a verified expired preference", async()=> {
  const { completeSearchIds, terminalReservationEvidence, expiredPreference, RELEASE_WAIT_MS } = await load("lib/ticketing/reservation-evidence.ts");
  const rows = [{id:123,external_reference:"order"},{id:"456",external_reference:"order"}];
  assert.deepEqual(completeSearchIds({results:rows,paging:{total:2}},"order"),["123","456"]);
  assert.equal(completeSearchIds({results:rows,paging:{total:3}},"order"),null);
  assert.equal(completeSearchIds({results:[rows[0],rows[0]],paging:{total:2}},"order"),null);
  assert.equal(completeSearchIds({results:rows,paging:{total:2}},"another"),null);
  assert.equal(terminalReservationEvidence([],[],100),"terminal:");
  const rejected={_id:"123",status:"rejected",issue:"none",grossCents:100,refundedCents:0};
  const cancelled={...rejected,_id:"456",status:"cancelled"};
  assert.equal(terminalReservationEvidence(["456","123"],[rejected,cancelled],100),"terminal:123,456");
  for(const status of ["pending","approved","authorized","in_process","in_mediation","refunded","charged_back"]) assert.equal(terminalReservationEvidence(["123"],[{...rejected,status}],100),null);
  assert.equal(terminalReservationEvidence(["123"],[{...rejected,issue:"amount_mismatch"}],100),null);
  assert.equal(terminalReservationEvidence(["123"],[rejected,cancelled],100),null);
  assert.equal(terminalReservationEvidence(["123"],[{...rejected,refundedCents:1}],100),null);
  const now=Date.now(), expiry=new Date(now-RELEASE_WAIT_MS-1000);
  const preference={id:"pref",external_reference:"order",expires:true,expiration_date_to:expiry.toISOString()};
  assert.equal(expiredPreference(preference,"order","pref",expiry,now),true);
  assert.equal(expiredPreference({...preference,expires:false},"order","pref",expiry,now),false);
  assert.equal(expiredPreference(preference,"other","pref",expiry,now),false);
  assert.equal(expiredPreference(preference,"order","pref",expiry,now-2000),false);
});

test("only full verified refunds are confirmed; disputes and partial refunds remain distinct",async()=>{
  const {refundedPaymentState}=await load("lib/ticketing/refund-state.ts");
  assert.deepEqual(refundedPaymentState("refunded",100,100),{status:"refunded",fullRefund:true,issue:"none"});
  assert.equal(refundedPaymentState("approved",100,100).fullRefund,true);
  assert.equal(refundedPaymentState("refunded",40,100).status,"review");
  assert.equal(refundedPaymentState("charged_back",100,100).fullRefund,false);
  assert.equal(refundedPaymentState("in_mediation",100,100).status,"in_mediation");
});

test("cart lines reject duplicate categories, invalid prices and more than ten seats",async()=>{const rules=await load("lib/ticketing/cart-rules.ts",{});const a={lotId:"507f1f77bcf86cd799439011",quantity:2,expectedPriceCents:3000};const b={lotId:"507f1f77bcf86cd799439012",quantity:1,expectedPriceCents:0};assert.equal(rules.parseCartLines([a,b]).length,2);assert.equal(rules.parseCartLines([a,a]),null);assert.equal(rules.parseCartLines([{...a,quantity:10},b]),null);assert.equal(rules.parseCartLines([{...a,expectedPriceCents:-1}]),null);});
test("multi-lot order partitions all reserved seats and checks totals",async()=>{const {orderSeatGroups}=await load("lib/ticketing/order-seats.ts");const order={lotId:"a",ticketId:"1",ticketIds:["1","2","3"],quantity:3,grossCents:6000,lineItems:[{lotId:"a",ticketIds:["1","2"],quantity:2,unitPriceCents:3000,listPriceCents:3000},{lotId:"b",ticketIds:["3"],quantity:1,unitPriceCents:0,listPriceCents:0}]};assert.equal(orderSeatGroups(order).length,2);assert.throws(()=>orderSeatGroups({...order,grossCents:5999}));assert.throws(()=>orderSeatGroups({...order,lineItems:[order.lineItems[0],{...order.lineItems[1],ticketIds:["2"]}]}));});
