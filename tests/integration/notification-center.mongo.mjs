import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import ts from "typescript";
import { RouteError } from "../../shared/http/route.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const requirePackage = createRequire(import.meta.url);
const cache = new Map();
const stubs = new Map([
  ["lib/mongodb.ts", { default: async () => mongoose, __esModule: true }],
  ["lib/mercado-pago.ts", { mercadoPagoActiveMode: async () => "test" }],
  ["shared/http/route.ts", { RouteError }],
]);
function load(relative) {
  if (stubs.has(relative)) return stubs.get(relative);
  if (cache.has(relative)) return cache.get(relative).exports;
  const filename = resolve(root, relative);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} }; cache.set(relative, mod);
  Function("require", "module", "exports", outputText)(name => {
    if (name.startsWith("@/") || name.startsWith(".")) {
      const local = name.startsWith("@/") ? name.slice(2) : resolve(dirname(filename), name).slice(root.length);
      const file = [local, local + ".ts", local + "/index.ts"].find(candidate => statSync(resolve(root, candidate), { throwIfNoEntry: false })?.isFile());
      assert.ok(file, `Local module not found: ${name}`);
      return load(file);
    }
    return requirePackage(name);
  }, mod, mod.exports);
  return mod.exports;
}
const model = name => load("models/" + name + ".ts").default;
const query = (changes = {}) => ({ category: "all", filter: "all", q: "", page: 1, pageSize: 20, ...changes });
const makeId = () => new mongoose.Types.ObjectId();

// Executes the production union, ownership predicates and persistence against Mongo.
// The fixture refuses remote databases and always drops its uniquely named database.
test("notification center Mongo: scoped pagination/search, durable state and new-source revisions", { timeout: 120_000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost MongoDB service");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.port, "27017"); assert.equal(target.username, ""); assert.equal(target.password, "");
  assert.equal(target.pathname, "/");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const dbName = "notification_center_ci_" + makeId();
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10_000 });
  try {
    const names = ["EventDB", "ParticipationRequestDB", "RSVPChangeNotificationDB", "RSVPDB", "BillingLedgerDB", "SupportTicketDB", "NotificationStateDB"];
    for (const name of names) { await model(name).createCollection(); await model(name).init(); }
    const Event = model("EventDB"), Request = model("ParticipationRequestDB"), Change = model("RSVPChangeNotificationDB");
    const Rsvp = model("RSVPDB"), Billing = model("BillingLedgerDB"), Support = model("SupportTicketDB"), State = model("NotificationStateDB");
    const { listNotificationFeed: list, mutateNotifications: mutate, markLegacyOrganizerNotificationsRead: legacyRead } = load("lib/notification-center/feed.ts");
    const orgA = makeId(), orgB = makeId(), userA = makeId(), userB = makeId(), colleagueId = makeId(), guestA = makeId(), guestB = makeId(), adminId = makeId();
    const eventA = makeId(), eventB = makeId(), legacy = makeId();
    const base = new Date("2026-12-09T14:00:00.000Z");
    const organizer = { role: "organizer", subjectId: String(userA), organizationId: String(orgA), recipientKey: `organizer:${userA}:${orgA}` };
    const colleague = { role: "organizer", subjectId: String(colleagueId), organizationId: String(orgA), recipientKey: `organizer:${colleagueId}:${orgA}` };
    const otherOrganizer = { role: "organizer", subjectId: String(userB), organizationId: String(orgB), recipientKey: `organizer:${userB}:${orgB}` };
    const guest = { role: "guest", subjectId: String(guestA), recipientKey: `guest:${guestA}` };
    const admin = { role: "admin", subjectId: String(adminId), recipientKey: `admin:${adminId}` };
    await Event.collection.insertMany([
      { _id: eventA, organizationId: orgA, eventName: "Evento Alfa", dateOfEvent: "2027-01-01", published: true, archivedAt: null },
      { _id: eventB, organizationId: orgB, eventName: "Evento secreto Beta", dateOfEvent: "2027-01-01", published: true, archivedAt: null },
      { _id: legacy, organizationId: null, eventName: "Evento legado", dateOfEvent: "2027-01-01", published: true },
    ]);
    const requestA = makeId();
    await Request.collection.insertMany([
      { _id: requestA, eventId: eventA, accountId: guestA, guestName: "Ana", status: "pending", createdAt: base, updatedAt: base },
      { _id: makeId(), eventId: eventB, accountId: guestB, guestName: "Segredo", status: "pending", createdAt: base, updatedAt: base },
      { _id: makeId(), eventId: legacy, accountId: guestB, guestName: "Legado", status: "pending", createdAt: base, updatedAt: base },
    ]);
    const olderChange = makeId();
    await Change.collection.insertMany([
      ...Array.from({ length: 24 }, (_, i) => ({ _id: makeId(), eventId: eventA, guestName: `Convidado ${i}`, changes: [{ field: "status", from: "pending", to: "confirmed" }], createdAt: new Date(base.getTime() + i * 1000), organizerReadAt: base })),
      { _id: olderChange, eventId: eventA, guestName: "Leitura antiga", changes: [{ field: "status", from: "pending", to: "confirmed" }], createdAt: new Date(base.getTime() - 1_000), organizerReadAt: null },
      { _id: makeId(), eventId: eventB, guestName: "Segredo Beta", changes: [], createdAt: base },
    ]);
    await Billing.collection.insertMany([
      { _id: makeId(), organizationId: orgA, kind: "subscription_renewed", mode: "test", state: "active", amountCents: 9900, metadata: { planName: "Essencial" }, createdAt: base },
      { _id: makeId(), organizationId: orgA, kind: "subscription_renewed", mode: "production", state: "active", amountCents: 9900, metadata: { planName: "Oculto em produção" }, createdAt: base },
    ]);
    const supportId = makeId();
    await Support.collection.insertMany([
      { _id: supportId, requesterRole: "organizer", requesterId: userA, organizationId: orgA, subject: "Ajuda Alfa", requesterName: "Ana", status: "answered", lastAdminMessageAt: base, lastRequesterMessageAt: new Date(base.getTime() - 1000), requesterUnread: true, adminUnread: false, createdAt: base },
      { _id: makeId(), requesterRole: "organizer", requesterId: userB, organizationId: orgA, subject: "Mensagem de outro membro", status: "answered", lastAdminMessageAt: base, requesterUnread: true, createdAt: base },
    ]);
    const rsvpId = makeId();
    await Rsvp.collection.insertMany([
      { _id: rsvpId, eventId: eventA, accountId: guestA, name: "Ana", status: "confirmed", companionCount: 1, guestResponseAt: base, createdAt: base },
      { _id: makeId(), eventId: eventB, accountId: guestB, name: "Segredo", status: "confirmed", guestResponseAt: base, createdAt: base },
    ]);

    const first = await list(organizer, query({ pageSize: 10 }));
    const second = await list(organizer, query({ pageSize: 10, page: 2 }));
    assert.equal(first.pagination.total, 28); assert.equal(first.items.length, 10);
    assert.equal(first.pagination.totalPages, 3);
    assert.equal(new Set([...first.items, ...second.items].map(item => item.id)).size, 20, "stable pagination has no repeated rows");
    assert.equal(first.counts.total, 28); assert.equal(first.counts.unread, 4);
    const older = await list(organizer, query({ category: "activity", filter: "unread" }));
    assert.equal(older.pagination.total, 1, "unread filter searches beyond the first page");
    assert.match(older.items[0].id, new RegExp(String(olderChange)));
    const titleSearch = await list(organizer, query({ q: "Presença confirmada", pageSize: 50 }));
    assert.equal(titleSearch.pagination.total, 25, "previous titles remain searchable");
    assert.equal((await list(organizer, query({ q: "confirmou presença" }))).pagination.total, 25);
    assert.equal(older.items[0].title, "Evento Alfa");
    assert.equal(older.items[0].description, "Leitura antiga confirmou presença.");
    assert.equal(older.items[0].symbol, "confirmed");
    assert.equal((await list(organizer, query({ q: ".*" }))).pagination.total, 0, "search treats regex syntax literally");
    assert.equal((await list(organizer, query({ q: "secreto" }))).pagination.total, 0, "search never expands organization scope");
    assert.equal((await list(organizer, query({ category: "billing" }))).pagination.total, 1, "provider test and production modes stay isolated");
    assert.equal((await list(organizer, query({ category: "support" }))).pagination.total, 1, "same organization does not grant another requester's conversations");
    const legacyFeed = await list(admin, query({ category: "requests" }));
    assert.equal(legacyFeed.items.length, 1); assert.equal(legacyFeed.items[0].eventId, String(legacy), "admin event feed stays legacy-only");
    assert.equal(legacyFeed.items[0].description, "Legado pediu para participar do evento.");
    const guestFeed = await list(guest, query());
    assert.equal(guestFeed.pagination.total, 2); assert.equal(guestFeed.counts.unread, 1, "outgoing pending request is not an unread response");
    assert.equal(guestFeed.items.find(item => item.category === "requests").canMarkUnread, false);
    assert.ok(guestFeed.items.every(item => item.eventId === String(eventA)));

    const mine = older.items[0];
    await mutate(organizer, [mine.id], "archive");
    assert.equal((await list(organizer, query({ filter: "archived" }))).items[0].id, mine.id);
    assert.equal((await list(organizer, query({ category: "activity", filter: "unread" }))).pagination.total, 0);
    assert.equal((await list(colleague, query({ category: "activity", filter: "unread" }))).pagination.total, 1, "archiving is private even between members of the same organization");
    await mutate(organizer, [mine.id], "restore");
    await mutate(organizer, [mine.id], "read");
    assert.equal((await list(organizer, query({ category: "activity", filter: "unread" }))).pagination.total, 0);
    assert.equal((await list(colleague, query({ category: "activity", filter: "unread" }))).pagination.total, 1, "reading one member's inbox leaves a colleague's unread notice intact");
    assert.equal((await Change.findById(olderChange).lean()).organizerReadAt, null, "new receipts never overwrite the old organization-wide baseline");
    assert.equal((await Change.findById(olderChange).lean()).createdAt.getTime(), base.getTime() - 1000, "marking read does not alter occurrence time");
    await mutate(organizer, [mine.id], "unread");
    assert.equal((await list(organizer, query({ category: "activity", filter: "unread" }))).pagination.total, 1, "explicit unread persists despite legacy receipt");
    const foreign = (await list(otherOrganizer, query({ category: "requests" }))).items[0];
    const before = await State.countDocuments();
    await assert.rejects(mutate(organizer, [mine.id, foreign.id], "archive"), error => error.code === "NOT_FOUND");
    assert.equal(await State.countDocuments(), before, "a mixed owner batch is rejected before writes");
    assert.equal((await list(organizer, query({ filter: "archived" }))).pagination.total, 0);
    assert.equal((await legacyRead(organizer, "change", [String(olderChange)])).updated, 1);
    assert.equal((await list(organizer, query({ category: "activity", filter: "unread" }))).pagination.total, 0, "the legacy endpoint uses the same member-specific state");
    assert.equal((await list(colleague, query({ category: "activity", filter: "unread" }))).pagination.total, 1);
    const foreignChange = (await list(otherOrganizer, query({ category: "activity" }))).items[0];
    assert.equal((await legacyRead(organizer, "change", [foreignChange.id.split(":")[1]])).updated, 0, "legacy source ids cannot escape the organizer's events");
    const billingNotice = (await list(organizer, query({ category: "billing" }))).items[0];
    await legacyRead(organizer, "billing", [billingNotice.id.split(":")[1]]);
    assert.equal((await list(organizer, query({ category: "billing", filter: "unread" }))).pagination.total, 0);
    assert.equal((await list(colleague, query({ category: "billing", filter: "unread" }))).pagination.total, 1, "billing receipts are per member, including old clients");

    const supportNotice = (await list(organizer, query({ category: "support" }))).items[0];
    await mutate(organizer, [supportNotice.id], "archive");
    await Support.collection.updateOne({ _id: supportId }, { $set: { lastAdminMessageAt: new Date(base.getTime() + 60_000), requesterUnread: true } });
    const newMessage = (await list(organizer, query({ category: "support", filter: "unread" }))).items[0];
    assert.notEqual(newMessage.id, supportNotice.id, "a new response gets a fresh occurrence identity");
    assert.equal(newMessage.archivedAt, null, "archiving an older message cannot hide the new response");
    await assert.rejects(mutate(organizer, [supportNotice.id], "read"), error => error.code === "NOT_FOUND", "stale tabs cannot mark newer responses read");
    const guestRsvp = guestFeed.items.find(item => item.category === "activity");
    assert.equal(guestRsvp.title, "Evento Alfa");
    assert.equal(guestRsvp.description, "Você confirmou presença com 1 acompanhante.");
    assert.deepEqual(guestRsvp.details, [{ label: "Data do evento", value: "01/01/2027" }]);
    await mutate(guest, [guestRsvp.id], "read");
    const originalResponseAt = (await Rsvp.findById(rsvpId).lean()).guestResponseAt;
    assert.equal(originalResponseAt.getTime(), base.getTime());
    await Rsvp.collection.updateOne({ _id: rsvpId }, { $set: { status: "maybe", guestResponseAt: new Date(base.getTime() + 60_000), guestResponseReadAt: null } });
    assert.equal((await list(guest, query({ filter: "unread" }))).pagination.total, 1);
    const originalRequest = (await list(organizer, query({ category: "requests" }))).items[0];
    await mutate(organizer, [originalRequest.id], "archive");
    await Request.collection.updateOne({ _id: requestA }, { $set: { requestedAt: new Date(base.getTime() + 120_000), updatedAt: new Date(base.getTime() + 120_000), status: "pending", adminReadAt: null, adminDismissedAt: null } });
    const repeatedRequest = (await list(organizer, query({ category: "requests", filter: "unread" }))).items[0];
    assert.notEqual(repeatedRequest.id, originalRequest.id, "a re-submitted request cannot inherit an earlier archived occurrence");
    assert.equal(repeatedRequest.archivedAt, null);
    await assert.rejects(mutate(organizer, [originalRequest.id], "read"), error => error.code === "NOT_FOUND");
    await Rsvp.collection.updateOne({ _id: rsvpId }, { $set: { status: "declined" } });
    const declined = (await list(guest, query({ q: "não vai" }))).items[0];
    assert.equal(declined.symbol, "declined");
    assert.equal(declined.description, "Você informou que não vai ao evento.");
    await Change.collection.insertOne({ _id: makeId(), eventId: eventA, guestName: "Maria",
      changes: [{ field: "giftReserved", from: "—", to: "Liquidificador" }], createdAt: base });
    const gift = (await list(organizer, query({ q: "Liquidificador" }))).items[0];
    assert.equal(gift.symbol, "gift");
    assert.equal(gift.description, "Maria reservou o presente “Liquidificador”.");
    assert.equal((await list(otherOrganizer, query({ q: "Liquidificador" }))).pagination.total, 0);
    await Change.collection.insertMany([
      { _id: makeId(), eventId: eventA, guestName: "Lia", changes: [{ field: "giftReleased", from: "—", to: 123 }], createdAt: base },
      { _id: makeId(), eventId: eventA, guestName: "José", changes: [{ field: "accountLinked", from: "—", to: "Sim" }, { field: "status", from: "pending", to: "confirmed" }], createdAt: base },
    ]);
    assert.equal((await list(organizer, query({ q: "123" }))).items[0].symbol, "gift");
    assert.equal((await list(organizer, query({ q: "Convidado vinculado" }))).items[0].description, "José confirmou presença.");
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect();
  }
});
