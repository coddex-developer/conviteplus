import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { ObjectId } from "mongodb";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

const id = value => new ObjectId(value.toString(16).padStart(24, "0"));
const accountA = id(1), accountB = id(2), eventA = id(10), eventB = id(11), organization = id(20);
const now = Date.parse("2030-06-12T12:00:00.000Z");
const date = value => new Date(value ?? now);
const equal = (left, right) => left == null || right == null ? left == null && right == null : String(left) === String(right);

// A small in-memory database adapter enforces only the Mongo operators these reads use.
// It deliberately returns extra document fields, so the real DTO mapper must allowlist them.
function matches(row, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some(clause => matches(row, clause));
    const actual = row[key];
    if (expected && typeof expected === "object" && !(expected instanceof ObjectId) && !(expected instanceof Date)) {
      if ("$in" in expected) return expected.$in.some(value => equal(actual, value));
      if ("$ne" in expected) return !equal(actual, expected.$ne);
    }
    return equal(actual, expected);
  });
}
function databaseModel(name, rows, calls) {
  return {
    async exists(filter) {
      calls.push({ name, method: "exists", filter });
      const row = rows.find(value => matches(value, filter));
      return row ? { _id: row._id } : null;
    },
    find(filter) {
      const call = { name, method: "find", filter, projection: null, sort: null, limit: null };
      calls.push(call);
      const query = {
        select(value) { call.projection = value; return query; },
        sort(value) { call.sort = value; return query; },
        limit(value) { call.limit = value; return query; },
        async lean() {
          let selected = rows.filter(value => matches(value, filter));
          if (call.sort) selected = selected.sort((left, right) => String(right._id).localeCompare(String(left._id)));
          if (call.limit !== null) selected = selected.slice(0, call.limit);
          return selected.map(value => ({ ...value }));
        },
      };
      return query;
    },
  };
}
function ticket(value = {}) { return { _id: id(30), accountId: accountA, holderAccountId: accountA, eventId: eventA, status: "issued", ...value }; }
function event(value = {}) { return { _id: eventA, organizationId: organization, ticketingMode: true, archivedAt: null, eventName: "Celebração", dateOfEvent: "2030-06-12", timeOfEvent: "18:00", ...value }; }
function config(value = {}) { return { eventId: eventA, enabled: true, cancelledAt: null, ...value }; }

async function walletFixture(options = {}) {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("TICKETING_ISOLATED_TEST_DATABASE", "true");
  const calls = [];
  const data = {
    GuestAccountDB: options.accounts ?? [{ _id: accountA, active: true, emailVerified: true }],
    EventTicketDB: options.tickets ?? [],
    EventDB: options.events ?? [event()],
    EventTicketLotDB: options.lots ?? [],
    EventTicketOrderDB: options.orders ?? [],
    EventTicketConfigDB: options.configs ?? [config()],
    TicketWaitlistDB: options.waiting ?? [],
  };
  const stubs = {
    "server-only": {},
    "lib/server-request-time.ts": { requestTimeMs: async () => { calls.push({ name: "clock" }); return now; } },
    "lib/guest-auth.ts": { getGuestSessionFromCookies: async () => { calls.push({ name: "session" }); return Object.hasOwn(options, "identity") ? options.identity : { accountId: accountA }; } },
    "lib/mongodb.ts": async () => { calls.push({ name: "connect" }); },
    "lib/ticketing/settings.ts": { ticketValue: async key => { calls.push({ name: "settings", key }); return key === "TICKETING_EXPERIMENTAL" ? options.enabled === false ? "false" : "true" : options.transfers === true ? "true" : "false"; } },
    "lib/ticketing/marketplace.ts": { marketplaceSettings: async () => { calls.push({ name: "marketplace" }); return options.marketplace ? { privateToken: "PROVIDER_SECRET" } : null; } },
    "lib/ticketing/apple-wallet.ts": { appleWalletSettings: () => options.apple ? { signerKey: "APPLE_SECRET" } : null },
    "lib/ticketing/google-wallet.ts": { googleWalletSettings: () => options.google ? { privateKey: "GOOGLE_SECRET" } : null },
    "lib/organizer-public-contact.ts": { getOrganizerPublicContact: async subject => { calls.push({ name: "public-contact", subject }); return "11999990000"; } },
    ...Object.fromEntries(Object.entries(data).map(([name, rows]) => [`models/${name}.ts`, databaseModel(name, rows, calls)])),
  };
  const service = await importSecurityModule("features/guest/server/guest-wallet.ts", stubs);
  return { ...service, calls };
}
afterEach(() => vi.unstubAllEnvs());

test("wallet flag-off and absent sessions stop before account or ticket reads", async () => {
  const disabled = await walletFixture({ enabled: false });
  assert.deepEqual(await disabled.getGuestWallet(), { kind: "disabled" });
  assert.deepEqual(disabled.calls, [{ name: "settings", key: "TICKETING_EXPERIMENTAL" }]);
  const anonymous = await walletFixture({ identity: null });
  assert.deepEqual(await anonymous.getGuestWallet(), { kind: "unauthenticated" });
  assert.deepEqual(anonymous.calls.map(call => call.name), ["settings", "session", "clock"]);
});

test("missing, inactive and unverified accounts cannot read tickets, buyer history or waitlists", async () => {
  for (const accounts of [[], [{ _id: accountA, active: false, emailVerified: true }], [{ _id: accountA, active: true, emailVerified: false }]]) {
    const fixture = await walletFixture({ accounts, tickets: [ticket()], orders: [{ _id: id(40), accountId: accountA, mode: "test" }], waiting: [{ _id: id(50), accountId: accountA, status: "waiting" }] });
    const result = await fixture.getGuestWallet();
    assert.equal(result.kind, "ready");
    assert.equal(result.wallet.verified, false);
    assert.deepEqual([result.wallet.tickets, result.wallet.history, result.wallet.waiting], [[], [], []]);
    assert.equal(fixture.calls.some(call => ["EventTicketDB", "EventTicketOrderDB", "TicketWaitlistDB"].includes(call.name)), false);
    assert.deepEqual(fixture.calls.find(call => call.name === "GuestAccountDB").filter, { _id: accountA, active: { $ne: false }, emailVerified: true });
  }
});

test("wallet reads are bounded, current-holder scoped, and buyer history remains account plus mode scoped", async () => {
  const legacyId = id(10000), transferId = id(10001), movedAwayId = id(10002), paidOrder = id(20000);
  const tickets = [
    ...Array.from({ length: 105 }, (_, index) => ticket({ _id: id(100 + index) })),
    ticket({ _id: legacyId, holderAccountId: null }),
    ticket({ _id: transferId, accountId: accountB, holderAccountId: accountA, orderId: paidOrder }),
    ticket({ _id: movedAwayId, accountId: accountA, holderAccountId: accountB }),
    ticket({ _id: id(10003), accountId: accountB, holderAccountId: null }),
  ];
  const orders = [
    ...Array.from({ length: 52 }, (_, index) => ({ _id: id(300 + index), accountId: accountA, mode: "test", status: "approved", createdAt: date() })),
    { _id: paidOrder, accountId: accountB, mode: "test", status: "approved", financialReview: false },
    { _id: id(20001), accountId: accountA, mode: "production", status: "approved" },
  ];
  const waiting = [
    ...Array.from({ length: 52 }, (_, index) => ({ _id: id(500 + index), accountId: accountA, eventId: eventA, joinedAt: date(now - 60000), status: index % 2 ? "waiting" : "notified" })),
    { _id: id(30000), accountId: accountB, eventId: eventA, status: "waiting" },
    { _id: id(30001), accountId: accountA, eventId: eventA, status: "withdrawn" },
  ];
  const fixture = await walletFixture({ tickets, orders, waiting });
  const { kind, wallet } = await fixture.getGuestWallet();
  assert.equal(kind, "ready");
  assert.equal(wallet.tickets.length, 100); assert.equal(wallet.history.length, 50); assert.equal(wallet.waiting.length, 50);
  assert.ok(wallet.tickets.some(row => row.id === String(legacyId)));
  assert.equal(wallet.tickets.find(row => row.id === String(transferId)).usable, true);
  assert.equal(wallet.tickets.some(row => row.id === String(movedAwayId)), false);
  assert.equal(wallet.history.some(row => row._id === String(paidOrder)), false);
  const ticketRead = fixture.calls.find(call => call.name === "EventTicketDB");
  assert.deepEqual(ticketRead.filter, { $or: [{ holderAccountId: accountA }, { holderAccountId: null, accountId: accountA }] });
  assert.equal(ticketRead.limit, 100); assert.deepEqual(ticketRead.sort, { _id: -1 });
  assert.equal(ticketRead.projection, "_id eventId lotId status orderId seatNumber");
  const historyRead = fixture.calls.find(call => call.name === "EventTicketOrderDB" && call.filter.accountId);
  assert.deepEqual(historyRead.filter, { accountId: accountA, mode: "test" });
  assert.equal(historyRead.limit, 50); assert.deepEqual(historyRead.sort, { _id: -1 });
  const paymentRead = fixture.calls.find(call => call.name === "EventTicketOrderDB" && call.filter._id);
  assert.deepEqual(paymentRead.filter, { _id: { $in: [paidOrder] }, mode: "test", status: "approved", financialReview: { $ne: true } });
  assert.equal(paymentRead.projection, "_id");
  const waitRead = fixture.calls.find(call => call.name === "TicketWaitlistDB");
  assert.deepEqual(waitRead.filter, { accountId: accountA, status: { $in: ["waiting", "notified", "offered", "expired"] } });
  assert.equal(waitRead.limit, 50); assert.deepEqual(waitRead.sort, { _id: -1 });
  const eventRead = fixture.calls.find(call => call.name === "EventDB");
  assert.equal(eventRead.filter.ticketingMode, true); assert.equal(eventRead.filter.archivedAt, null);
  assert.ok(eventRead.filter._id.$in.every(value => equal(value, eventA)));
});

const inaccessible = "Acesso indisponível · consulte o pedido";
test.each([
  { name: "free issued", usable: true, status: "Válido" },
  { name: "approved paid", order: { status: "approved", financialReview: false }, usable: true, status: "Válido" },
  { name: "pending payment", order: { status: "pending" }, status: inaccessible },
  { name: "approved with financial review", order: { status: "approved", financialReview: true }, status: inaccessible },
  { name: "approved in another mode", order: { status: "approved", mode: "production" }, status: inaccessible },
  { name: "missing payment", missingOrder: true, status: inaccessible },
  { name: "used ticket", ticketStatus: "used", status: "Utilizado" },
  { name: "reserved ticket", ticketStatus: "reserved", status: "Aguardando confirmação do pagamento" },
  { name: "cancelled ticket", ticketStatus: "cancelled", status: "Cancelado" },
  { name: "cancelled event", config: { cancelledAt: date() }, status: "Evento cancelado" },
  { name: "event ending exactly now", event: { ticketEndsAt: date().toISOString() }, status: "Evento encerrado" },
  { name: "event ending in the future", event: { ticketEndsAt: date(now + 1000).toISOString() }, usable: true, status: "Válido" },
  { name: "disabled event", config: { enabled: false }, status: inaccessible },
  { name: "missing configuration", noConfig: true, status: inaccessible },
  { name: "missing event", noEvent: true, status: inaccessible },
  { name: "archived event", event: { archivedAt: date() }, status: inaccessible },
  { name: "non-ticket event", event: { ticketingMode: false }, status: inaccessible },
])("wallet eligibility: $name", async scenario => {
  const orderId = id(41), paid = Boolean(scenario.order || scenario.missingOrder);
  const fixture = await walletFixture({
    tickets: [ticket({ status: scenario.ticketStatus ?? "issued", ...(paid ? { orderId } : {}) })],
    events: scenario.noEvent ? [] : [event(scenario.event)],
    configs: scenario.noConfig ? [] : [config(scenario.config)],
    orders: scenario.order ? [{ _id: orderId, accountId: accountA, mode: "test", ...scenario.order }] : [],
  });
  const result = await fixture.getGuestWallet(), row = result.wallet.tickets[0];
  assert.equal(row.usable, scenario.usable === true);
  assert.equal(row.status, scenario.status);
  assert.equal(row.paid, paid);
});

test("lot data cannot cross event boundaries even when both events are present in one wallet", async () => {
  const wrongLot = id(80), ticketA = id(81), ticketB = id(82);
  const fixture = await walletFixture({
    tickets: [ticket({ _id: ticketA, lotId: wrongLot }), ticket({ _id: ticketB, eventId: eventB, lotId: wrongLot })],
    events: [event(), event({ _id: eventB, eventName: "Outro evento" })],
    configs: [config(), config({ eventId: eventB })],
    lots: [{ _id: wrongLot, eventId: eventB, name: "Lote do outro evento", description: "Regras exclusivas do outro evento" }],
  });
  const { wallet } = await fixture.getGuestWallet();
  const first = wallet.tickets.find(row => row.id === String(ticketA));
  const second = wallet.tickets.find(row => row.id === String(ticketB));
  assert.equal(first.lot, null); assert.equal(first.showInformation, false); assert.deepEqual(first.printInformation, []);
  assert.equal(JSON.stringify(first).includes("outro evento"), false);
  assert.equal(second.lot.text, "Regras exclusivas do outro evento");
  assert.ok(second.printInformation.includes("Lote do outro evento"));
});

function assertPlain(value) {
  if (Array.isArray(value)) { value.forEach(assertPlain); return; }
  if (value && typeof value === "object") {
    assert.equal(Object.getPrototypeOf(value), Object.prototype, "DTO contains a database object or Date");
    Object.values(value).forEach(assertPlain);
  }
}

test("wallet DTOs serialize only display fields, sanitize rich text and retain only the buyer's payment history", async () => {
  const transferredOrder = id(90), buyerOrder = id(91), lotId = id(92);
  const rich = { type: "doc", secret: "RICH_SECRET", content: [{ type: "paragraph", attrs: { secret: "RICH_SECRET" }, content: [{ type: "text", text: "Descrição segura" }] }] };
  const unsafe = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Clique", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }] };
  const fixture = await walletFixture({
    transfers: true, marketplace: true, apple: true, google: true,
    tickets: [ticket({ accountId: accountB, orderId: transferredOrder, lotId, seatNumber: 2, qrSecret: "QR_SECRET", buyerEmail: "other@example.invalid" })],
    events: [event({ eventName: "Evento indisponível", ticketDescriptionRich: rich, ticketDescription: "Descrição antiga", privateToken: "EVENT_SECRET" })],
    configs: [config({ ticketAppearance: "unsupported", publicRules: "Regras públicas", publicRulesRich: unsafe, webhookSecret: "WEBHOOK_SECRET" })],
    lots: [{ _id: lotId, eventId: eventA, name: "Lote público", description: "Condições do lote", internalKey: "LOT_SECRET" }],
    orders: [
      { _id: transferredOrder, accountId: accountB, mode: "test", status: "approved", paymentId: "other-buyer-payment", payerEmail: "other@example.invalid" },
      { _id: buyerOrder, accountId: accountA, mode: "test", status: "approved", grossCents: 1000, feeCents: 100, paymentId: "own-payment-reference", createdAt: date(), expiresAt: date(now + 60000), lastVerifiedAt: date(now - 1000), releaseAt: date(now + 86400000), providerToken: "PAYMENT_SECRET" },
    ],
    waiting: [{ _id: id(93), accountId: accountA, eventId: eventA, status: "notified", joinedAt: date(now - 60000), version: 7, internalToken: "WAIT_SECRET" }],
  });
  const result = await fixture.getGuestWallet(), { wallet } = result, card = wallet.tickets[0];
  assertPlain(result);
  assert.equal(card.paid, true); assert.equal(card.seatNumber, 2); assert.equal(card.usable, true);
  assert.equal(card.title, "Evento indisponível"); assert.equal(card.printTitle, "Evento indisponível");
  assert.equal(card.appearance, "classic"); assert.equal(card.subtitle, "12/06/2030 · 18:00");
  assert.equal(card.description.rich.content[0].content[0].text, "Descrição segura");
  assert.equal(card.rules.rich, null); assert.equal(card.rules.text, "Regras públicas");
  assert.deepEqual(card.printInformation, ["Lote público", "Condições do lote", "Descrição segura", "Regras públicas"]);
  for (const key of ["accountId", "holderAccountId", "organizationId", "orderId", "qrSecret", "buyerEmail"]) assert.equal(key in card, false);
  assert.equal(wallet.history.length, 1); assert.equal(wallet.history[0]._id, String(buyerOrder));
  assert.equal(wallet.history[0].paymentId, "own-payment-reference");
  assert.equal(wallet.history[0].createdAt, date().toISOString());
  assert.equal(wallet.history[0].expiresAt, date(now + 60000).toISOString());
  assert.equal(wallet.history[0].lastVerifiedAt, date(now - 1000).toISOString());
  assert.equal(wallet.history[0].releaseAt, date(now + 86400000).toISOString());
  assert.deepEqual(wallet.waiting, [{ id: String(id(93)), eventId: String(eventA), eventName: "Evento indisponível", status: "waiting", offer: null }]);
  assert.deepEqual([wallet.transfers, wallet.appleWalletReady, wallet.googleWalletReady, wallet.canReconcile], [true, true, true, true]);
  const serialized = JSON.stringify(wallet);
  for (const secret of ["SECRET", "other@example.invalid", "other-buyer-payment", String(transferredOrder)]) assert.equal(serialized.includes(secret), false, secret);
  assert.ok(card.support.startsWith("https://wa.me/5511999990000?text="));
  assert.deepEqual(fixture.calls.filter(call => call.name === "public-contact").map(call => call.subject), [String(organization)]);
});

test("wallet offer summaries are recipient scoped, omit acceptance IDs and stop calling expired holds reserved", async () => {
  const active = { _id: id(600), eventId: eventA, accountId: accountA, status: "offered", joinedAt: date(now - 60000), offerId: id(610), offerLotId: id(611), offerPriceCents: 2500, offerExpiresAt: date(now + 60000) };
  const fixture = await walletFixture({ waiting: [active, { ...active, _id: id(601), offerExpiresAt: date(now) }, { ...active, _id: id(602), accountId: accountB }, { ...active, _id: id(603), status: "accepted" }] });
  const { wallet } = await fixture.getGuestWallet();
  assert.equal(wallet.waiting.length, 2);
  const offered = wallet.waiting.find(row => row.id === String(id(600))), expired = wallet.waiting.find(row => row.id === String(id(601)));
  assert.deepEqual(offered.offer, { expiresAt: date(now + 60000).toISOString(), priceCents: 2500 });
  assert.equal(offered.eventName, "Celebração");
  assert.equal(expired.status, "expired"); assert.equal(expired.offer, null);
  for (const privateValue of [String(accountB), String(id(610)), String(id(611))]) assert.equal(JSON.stringify(wallet.waiting).includes(privateValue), false);
  assert.equal(wallet.waiting.some(row => row.id === String(id(602)) || row.id === String(id(603))), false);
});
