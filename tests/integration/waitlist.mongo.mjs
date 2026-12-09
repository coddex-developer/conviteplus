import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";

let preferences = 0;
const load = securityModuleLoader({
  "lib/mongodb.ts": { default: async () => mongoose, __esModule: true },
  "lib/ticketing/settings.ts": { ticketValue: async key => process.env[key] ?? (key === "TICKETING_SALES_PAUSED" ? "true" : undefined) },
  "lib/ticketing/marketplace.ts": {
    marketplaceSettings: async () => ({ feeBps: 0, mode: "test" }),
    sellerCredentials: async () => ({ collectorId: "42", accessToken: "synthetic-provider-token" }),
    createTestPreference: async order => { preferences++; return { preferenceId: "pref-" + order.id, checkoutUrl: "https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=" + order.id }; },
  },
  "lib/privacy-asset-cleanup.ts": { enqueueProfilePhotoCleanup: async () => {} },
});
const model = name => load("models/" + name + ".ts").default;
const id = () => new mongoose.Types.ObjectId();

test("Mongo waitlist: FIFO offers, exact reservation transfer, expiry races, privacy and rollback", { timeout: 120000 }, async t => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/"); assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  process.env.TICKETING_ISOLATED_TEST_DATABASE = "true";
  process.env.TICKETING_EXPERIMENTAL = "true";
  process.env.TICKETING_FREE_ENABLED = "true";
  process.env.TICKETING_EMAIL_TEST_ENABLED = "false";
  process.env.TICKETING_SALES_PAUSED = "false";
  process.env.TICKETING_MULTI_TEST_ENABLED = "true";
  process.env.TICKETING_COUPONS_TEST_ENABLED = "true";
  process.env.TICKETING_TRANSFER_ENABLED = "true";
  await mongoose.connect(uri, { dbName: "waitlist_ci_" + id(), serverSelectionTimeoutMS: 10000 });
  try {
    const names = ["GuestAccountDB", "UserDB", "OrganizationDB", "OrganizationMemberDB", "EventDB", "EventTicketConfigDB", "EventTicketLotDB", "EventTicketDB", "EventTicketOrderDB", "TicketWaitlistDB", "TicketSellerDB", "TicketMailDB", "TicketCouponDB", "RSVPDB", "TicketPaymentObservationDB", "TicketGatePermissionDB", "AuditLogDB", "SessionDB", "GuestOtpDB", "GoogleOAuthFlowDB", "IndividualInvitationDB", "ParticipationRequestDB", "RSVPChangeNotificationDB", "GiftItemDB", "TicketTransferDB", "TicketTransferAuditDB", "EmailNotificationDB", "NotificationOutboxDB", "SupportTicketDB", "SupportMessageDB", "PrivacyRequestDB", "PrivacyAssetDeletionDB"];
    for (const name of names) { await model(name).createCollection(); await model(name).init(); }
    const Account = model("GuestAccountDB"), Event = model("EventDB"), Config = model("EventTicketConfigDB"), Lot = model("EventTicketLotDB"), Ticket = model("EventTicketDB"), Order = model("EventTicketOrderDB"), Wait = model("TicketWaitlistDB"), Mail = model("TicketMailDB");
    const service = load("lib/ticketing/service.ts"), waitlist = load("lib/ticketing/waitlist.ts"), orders = load("lib/ticketing/orders.ts");
    const { withDbTransaction } = load("lib/db-transaction.ts");
    const organizationId = id();
    await model("OrganizationDB").create({ _id: organizationId, name: "Synthetic waitlist organization" });
    await model("TicketSellerDB").create({ organizationId, collectorId: "42", mode: "test", tokenEncrypted: "synthetic", refreshEncrypted: "synthetic", expiresAt: new Date(Date.now() + 86400000) });
    let serial = 0;
    const account = () => Account.create({ email: "waitlist-" + (++serial) + "@example.invalid", emailVerified: true });
    const fixture = async (priceCents = 0) => {
      const event = await Event.create({ organizationId, eventName: "Synthetic", image: "/test", dateOfEvent: "2035-01-01", timeOfEvent: "18:00", addressOfEvent: "Synthetic", city: "Synthetic", state: "DF", ticketingMode: true, published: true });
      await Config.create({ eventId: event._id, enabled: true, waitlistEnabled: true, capacity: 1, registrationClosesAt: new Date(Date.now() + 86400000) });
      const lot = await Lot.create({ eventId: event._id, organizationId, name: "Synthetic lot", priceCents, capacity: 1, startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000), status: "active" });
      return { eventId: event._id, lotId: lot._id };
    };
    const queue = async (f, people, legacy = false) => {
      for (let index = 0; index < people.length; index++) await Wait.create({ eventId: f.eventId, accountId: people[index]._id, status: legacy && index === 0 ? "notified" : "waiting", joinedAt: new Date(Date.now() - 60000 + index * 1000), ...(legacy && index === 0 ? { notifiedAt: new Date(), nextCheckAt: new Date(Date.now() + 900000) } : {}) });
    };
    const offer = (f, person) => Wait.findOne({ eventId: f.eventId, accountId: person._id }).lean();
    const allocated = async (f, expected) => {
      assert.equal((await Config.findOne({ eventId: f.eventId })).allocated, expected, "event inventory");
      assert.equal((await Lot.findById(f.lotId)).allocated, expected, "lot inventory");
      const seats = await Ticket.countDocuments({ eventId: f.eventId, status: { $ne: "cancelled" } });
      const offers = await Wait.countDocuments({ eventId: f.eventId, status: "offered" });
      assert.equal(seats + offers, expected, "each counted seat belongs to one ticket or one unaccepted offer");
    };
    const code = expected => error => error.code === expected;

    await t.test("cancellation preserves FIFO and legacy notified rows; concurrent workers allocate one seat without SMTP", async () => {
      const f = await fixture(), holder = await account(), first = await account(), second = await account(), outsider = await account();
      const issued = await service.issueFreeTicket(String(f.eventId), String(holder._id), String(f.lotId));
      assert.equal(await waitlist.changeGuestWaitlist(String(f.eventId), String(first._id), "join"), true);
      const firstJoined = (await offer(f, first)).joinedAt;
      await Wait.updateOne({ eventId: f.eventId, accountId: first._id }, { $set: { status: "notified", notifiedAt: new Date(), nextCheckAt: new Date(Date.now() + 900000) } });
      assert.equal(await waitlist.changeGuestWaitlist(String(f.eventId), String(second._id), "join"), true);
      await service.cancelFreeTicket(String(f.eventId), String(holder._id), issued.id);
      await assert.rejects(service.issueFreeTicket(String(f.eventId), String(outsider._id), String(f.lotId)), code("WAITLIST_PRIORITY"));
      await Promise.all([waitlist.sweepWaitlistOffers(), waitlist.sweepWaitlistOffers(), waitlist.sweepWaitlistOffers()]);
      const firstOffer = await offer(f, first);
      assert.equal(firstOffer.status, "offered"); assert.equal(firstOffer.joinedAt.getTime(), firstJoined.getTime());
      assert.equal((await offer(f, second)).status, "waiting"); assert.ok(firstOffer.offerExpiresAt > new Date());
      assert.ok(firstOffer.offerExpiresAt.getTime() - firstOffer.offeredAt.getTime() <= 900000);
      await allocated(f, 1); assert.equal(await Mail.countDocuments({ eventId: f.eventId }), 0);
    });

    await t.test("publication pauses preserve FIFO and live offers while blocking joins, new offers and acceptance", async () => {
      const f = await fixture(), first = await account(), second = await account(), outsider = await account();
      await queue(f, [first, second]);
      const joinedAt = (await offer(f, first)).joinedAt;
      await Config.updateOne({ eventId: f.eventId }, { $set: { publicationPausedAt: new Date() } });
      assert.equal(await waitlist.changeGuestWaitlist(String(f.eventId), String(outsider._id), "join"), false);
      await waitlist.sweepWaitlistOffers();
      assert.equal((await offer(f, first)).status, "waiting"); assert.equal((await offer(f, second)).status, "waiting");
      assert.equal((await offer(f, first)).joinedAt.getTime(), joinedAt.getTime()); await allocated(f, 0);
      await Config.updateOne({ eventId: f.eventId }, { $set: { publicationPausedAt: null } });
      await Wait.updateMany({ eventId: f.eventId, status: "waiting" }, { $set: { nextCheckAt: null } });
      await waitlist.sweepWaitlistOffers(); const held = await offer(f, first);
      assert.equal(held.status, "offered"); await allocated(f, 1);
      await Config.updateOne({ eventId: f.eventId }, { $set: { publicationPausedAt: new Date() } });
      await assert.rejects(service.issueFreeTicket(String(f.eventId), String(first._id), String(f.lotId), String(held.offerId)), code("REGISTRATION_UNAVAILABLE"));
      await Wait.updateOne({ _id: held._id }, { $set: { nextCheckAt: null } }); await waitlist.sweepWaitlistOffers();
      assert.equal((await offer(f, first)).status, "offered"); await allocated(f, 1);
      await Wait.updateOne({ _id: held._id }, { $set: { offerExpiresAt: new Date(Date.now() - 1) } }); await waitlist.sweepWaitlistOffers();
      assert.equal((await offer(f, first)).status, "expired"); assert.equal((await offer(f, second)).status, "waiting"); await allocated(f, 0);
      assert.equal(await waitlist.changeGuestWaitlist(String(f.eventId), String(second._id), "leave"), true);
      assert.equal((await offer(f, second)).status, "withdrawn");
    });

    await t.test("an offer belongs to one recipient and repeated free acceptance creates only one ticket", async () => {
      const f = await fixture(), first = await account(), other = await account(); await queue(f, [first]); await waitlist.sweepWaitlistOffers();
      const row = await offer(f, first), value = String(row.offerId);
      assert.equal(await waitlist.getGuestWaitlist(String(f.eventId), String(other._id)), null);
      await assert.rejects(service.issueFreeTicket(String(f.eventId), String(other._id), String(f.lotId), value), code("WAITLIST_OFFER_UNAVAILABLE"));
      await assert.rejects(service.issueFreeTicket(String(f.eventId), String(first._id), String(id()), value), code("WAITLIST_OFFER_UNAVAILABLE"));
      const accepted = await Promise.all([1, 2].map(() => service.issueFreeTicket(String(f.eventId), String(first._id), String(f.lotId), value)));
      assert.equal(accepted[0].id, accepted[1].id); assert.equal(accepted.filter(result => result.replayed).length, 1);
      assert.equal((await offer(f, first)).status, "accepted"); await allocated(f, 1);
      await waitlist.sweepWaitlistOffers(); await allocated(f, 1);
    });

    await t.test("expired acceptance and worker expiry cannot double-spend a seat; the next person gets a different offer", async () => {
      const f = await fixture(), first = await account(), second = await account(); await queue(f, [first, second]); await waitlist.sweepWaitlistOffers();
      const old = await offer(f, first);
      await Wait.updateOne({ _id: old._id }, { $set: { offerExpiresAt: new Date(Date.now() - 1) } });
      const race = await Promise.allSettled([service.issueFreeTicket(String(f.eventId), String(first._id), String(f.lotId), String(old.offerId)), waitlist.sweepWaitlistOffers(), waitlist.sweepWaitlistOffers()]);
      assert.equal(race[0].status, "rejected"); assert.equal(race[0].reason.code, "WAITLIST_OFFER_EXPIRED");
      assert.equal((await offer(f, first)).status, "expired"); const next = await offer(f, second);
      assert.equal(next.status, "offered"); assert.notEqual(String(next.offerId), String(old.offerId)); await allocated(f, 1);
      await waitlist.sweepWaitlistOffers(); await allocated(f, 1);
    });

    await t.test("acceptance racing a withdrawal has one terminal owner and leaves no orphaned allocation", async () => {
      const f = await fixture(), first = await account(), next = await account(); await queue(f, [first, next]); await waitlist.sweepWaitlistOffers();
      const row = await offer(f, first);
      await Promise.allSettled([service.issueFreeTicket(String(f.eventId), String(first._id), String(f.lotId), String(row.offerId)), waitlist.changeGuestWaitlist(String(f.eventId), String(first._id), "leave"), waitlist.sweepWaitlistOffers()]);
      await waitlist.sweepWaitlistOffers();
      const end = await offer(f, first);
      assert.ok(["accepted", "withdrawn"].includes(end.status)); await allocated(f, 1);
      assert.equal(await Ticket.countDocuments({ eventId: f.eventId, accountId: first._id, status: "issued" }), end.status === "accepted" ? 1 : 0);
      assert.equal((await offer(f, next)).status, end.status === "accepted" ? "waiting" : "offered");
    });

    await t.test("leaving twice releases once, and rejoining after expiry goes behind existing waiters", async () => {
      const f = await fixture(), first = await account(), second = await account(); await queue(f, [first, second]); await waitlist.sweepWaitlistOffers();
      const old = await offer(f, first);
      await Wait.updateOne({ _id: old._id }, { $set: { offerExpiresAt: new Date(Date.now() - 1) } });
      assert.equal(await waitlist.changeGuestWaitlist(String(f.eventId), String(first._id), "join"), true);
      const rejoined = await offer(f, first); assert.equal(rejoined.status, "waiting"); assert.equal(rejoined.offerId, null); assert.ok(rejoined.joinedAt > (await offer(f, second)).joinedAt);
      await allocated(f, 0); await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, second)).status, "offered");
      await assert.rejects(service.issueFreeTicket(String(f.eventId), String(first._id), String(f.lotId), String(old.offerId)), code("WAITLIST_OFFER_UNAVAILABLE"));
      await Promise.all([waitlist.changeGuestWaitlist(String(f.eventId), String(second._id), "leave"), waitlist.changeGuestWaitlist(String(f.eventId), String(second._id), "leave")]);
      await allocated(f, 0); await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, first)).status, "offered"); await allocated(f, 1);
    });

    await t.test("inactive/unverified heads do not starve the queue, and a recipient outside the mail allowlist can receive an in-app offer", async () => {
      const f = await fixture(), inactive = await account(), unverified = await account(), current = await account();
      await Account.updateOne({ _id: inactive._id }, { $set: { active: false } }); await Account.updateOne({ _id: unverified._id }, { $set: { emailVerified: false } });
      await queue(f, [inactive, unverified, current], true);
      process.env.TICKETING_EMAIL_TEST_ENABLED = "true"; process.env.TICKETING_EMAIL_TEST_RECIPIENTS = "unrelated@example.invalid";
      try { await waitlist.sweepWaitlistOffers(); } finally { process.env.TICKETING_EMAIL_TEST_ENABLED = "false"; }
      assert.equal((await offer(f, inactive)).status, "withdrawn"); assert.equal((await offer(f, unverified)).status, "withdrawn"); assert.equal((await offer(f, current)).status, "offered");
      assert.equal(await Mail.countDocuments({ eventId: f.eventId, recipientId: current._id, kind: "waitlist_available" }), 1); await allocated(f, 1);
    });

    await t.test("paid offer validates price and coupon, transfers its allocation once, and resumes the same checkout", async () => {
      const f = await fixture(5000), buyer = await account(); await queue(f, [buyer]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, buyer);
      const coupon = await model("TicketCouponDB").create({ eventId: f.eventId, organizationId, code: "RESERVA10", bps: 1000, maxUses: 2, expiresAt: new Date(Date.now() + 3600000), active: true });
      const before = preferences;
      await assert.rejects(orders.startTicketOrder(String(f.eventId), String(buyer._id), [{ lotId: String(f.lotId), quantity: 1, expectedPriceCents: 4999 }], undefined, String(row.offerId)), code("PRICE_CHANGED"));
      assert.equal((await offer(f, buyer)).status, "offered"); await allocated(f, 1);
      const lines = [{ lotId: String(f.lotId), quantity: 1, expectedPriceCents: 4500 }];
      const first = await orders.startTicketOrder(String(f.eventId), String(buyer._id), lines, "RESERVA10", String(row.offerId));
      const repeated = await orders.startTicketOrder(String(f.eventId), String(buyer._id), lines, "RESERVA10", String(row.offerId).toUpperCase());
      assert.equal(first.orderId, repeated.orderId); assert.equal(preferences - before, 1);
      const saved = await Order.findById(first.orderId); assert.equal(String(saved.waitlistOfferId), String(row.offerId)); assert.equal(saved.grossCents, 4500); assert.equal(saved.quantity, 1);
      assert.equal((await model("TicketCouponDB").findById(coupon._id)).uses, 1); assert.equal((await offer(f, buyer)).status, "accepted"); await allocated(f, 1);
      await Wait.updateOne({ _id: row._id }, { $set: { offerExpiresAt: new Date(0), nextCheckAt: new Date(0) } });
      await waitlist.sweepWaitlistOffers(); await allocated(f, 1); assert.equal((await Order.findById(first.orderId)).status, "pending", "financial reservation follows its existing provider evidence policy");
    });

    await t.test("changing the lot price cannot spend an offer at its old snapshot", async () => {
      const f = await fixture(5000), buyer = await account(); await queue(f, [buyer]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, buyer);
      await Lot.updateOne({ _id: f.lotId }, { $set: { priceCents: 6000 } });
      await assert.rejects(orders.startTicketOrder(String(f.eventId), String(buyer._id), [{ lotId: String(f.lotId), quantity: 1, expectedPriceCents: 5000 }], undefined, String(row.offerId)), code("WAITLIST_OFFER_CHANGED"));
      await allocated(f, 1); await Wait.updateOne({ _id: row._id }, { $set: { nextCheckAt: new Date(0) } }); await waitlist.sweepWaitlistOffers(); await allocated(f, 0);
    });

    await t.test("a paid offer cannot cross marketplace environments", async () => {
      const f = await fixture(5000), buyer = await account(); await queue(f, [buyer]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, buyer);
      assert.equal(row.offerMode, "test");
      // Synthetic foreign-mode record; no production configuration or provider is enabled.
      await Wait.updateOne({ _id: row._id }, { $set: { offerMode: "production", nextCheckAt: new Date(0) } });
      await assert.rejects(orders.startTicketOrder(String(f.eventId), String(buyer._id), [{ lotId: String(f.lotId), quantity: 1, expectedPriceCents: 5000 }], undefined, String(row.offerId)), code("WAITLIST_OFFER_UNAVAILABLE"));
      assert.equal(await Order.countDocuments({ eventId: f.eventId }), 0); await allocated(f, 1);
      await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, buyer)).status, "withdrawn"); await allocated(f, 0);
    });

    await t.test("an original buyer with a transferred free ticket is not offered an unclaimable second free ticket", async () => {
      const f = await fixture(), buyer = await account(), holder = await account(), next = await account();
      const issued = await service.issueFreeTicket(String(f.eventId), String(buyer._id), String(f.lotId));
      await Ticket.updateOne({ _id: issued.id }, { $set: { holderAccountId: holder._id } }); await queue(f, [buyer, next]);
      await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, buyer)).status, "withdrawn"); assert.equal((await offer(f, next)).status, "waiting");
      await service.cancelFreeTicket(String(f.eventId), String(holder._id), issued.id);
      await Wait.updateOne({ eventId: f.eventId, accountId: next._id }, { $set: { nextCheckAt: new Date(0) } });
      await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, next)).status, "offered"); await allocated(f, 1);
    });

    await t.test("an allocated offer remains claimable when a predecessor lot reopens, for free and paid lots", async () => {
      for (const priceCents of [0, 5000]) {
        const f = await fixture(), holder = await account(), buyer = await account(), outsider = await account();
        await Config.updateOne({ eventId: f.eventId }, { $set: { capacity: 2 } });
        const later = await Lot.create({ eventId: f.eventId, organizationId, predecessorLotId: f.lotId, name: "Next lot", priceCents, capacity: 1, startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000), status: "active" });
        const issued = await service.issueFreeTicket(String(f.eventId), String(holder._id), String(f.lotId));
        await queue(f, [buyer]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, buyer);
        assert.equal(row.status, "offered"); assert.equal(String(row.offerLotId), String(later._id));
        await service.cancelFreeTicket(String(f.eventId), String(holder._id), issued.id);
        const buy = (person, reserved) => priceCents === 0
          ? service.issueFreeTicket(String(f.eventId), String(person._id), String(later._id), reserved)
          : orders.startTicketOrder(String(f.eventId), String(person._id), [{ lotId: String(later._id), quantity: 1, expectedPriceCents: priceCents }], undefined, reserved);
        await assert.rejects(buy(outsider), code("LOT_UNAVAILABLE"), "ordinary purchases still obey the predecessor sequence");
        await buy(buyer, String(row.offerId));
        assert.equal((await offer(f, buyer)).status, "accepted");
        assert.equal((await Config.findOne({ eventId: f.eventId })).allocated, 1);
        assert.equal((await Lot.findById(f.lotId)).allocated, 0);
        assert.equal((await Lot.findById(later._id)).allocated, 1);
        assert.equal(await Ticket.countDocuments({ eventId: f.eventId, lotId: later._id, status: { $ne: "cancelled" } }), 1);
      }
    });

    await t.test("acceptance revalidates eligibility after a real incoming transfer, for free and paid offers", async () => {
      const transfers = load("lib/ticketing/transfers.ts");
      for (const priceCents of [0, 5000]) {
        const f = await fixture(), holder = await account(), recipient = await account();
        await Config.updateOne({ eventId: f.eventId }, { $set: { capacity: 2 } });
        const targetLot = await Lot.create({ eventId: f.eventId, organizationId, name: "Offer lot", priceCents, capacity: 1, startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000), status: "active" });
        const issued = await service.issueFreeTicket(String(f.eventId), String(holder._id), String(f.lotId));
        await queue(f, [recipient]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, recipient);
        assert.equal(String(row.offerLotId), String(targetLot._id));
        const proof = await transfers.beginTransfer(issued.id, String(holder._id), recipient.email); assert.ok(proof);
        assert.equal(await transfers.acceptTransfer(String(recipient._id), proof), true);
        const accept = () => priceCents === 0
          ? service.issueFreeTicket(String(f.eventId), String(recipient._id), String(targetLot._id), String(row.offerId))
          : orders.startTicketOrder(String(f.eventId), String(recipient._id), [{ lotId: String(targetLot._id), quantity: 1, expectedPriceCents: priceCents }], undefined, String(row.offerId));
        await assert.rejects(accept(), code("WAITLIST_OFFER_UNAVAILABLE"));
        assert.equal((await offer(f, recipient)).status, "offered"); assert.equal(await Ticket.countDocuments({ eventId: f.eventId, lotId: targetLot._id }), 0);
        await Wait.updateOne({ _id: row._id }, { $set: { nextCheckAt: new Date(0) } }); await waitlist.sweepWaitlistOffers();
        assert.equal((await offer(f, recipient)).status, "withdrawn");
        assert.equal((await Config.findOne({ eventId: f.eventId })).allocated, 1); assert.equal((await Lot.findById(targetLot._id)).allocated, 0);
        assert.equal(String((await Ticket.findById(issued.id)).holderAccountId), String(recipient._id));
      }
    });

    await t.test("disabling the event queue withdraws waiting rows and releases only unaccepted offers", async () => {
      const f = await fixture(), first = await account(), second = await account(); await queue(f, [first, second]); await waitlist.sweepWaitlistOffers();
      await withDbTransaction(async session => { await Event.updateOne({ _id: f.eventId }, { $inc: { guestQuotaGuard: 1 } }, { session }); await Config.updateOne({ eventId: f.eventId }, { $set: { waitlistEnabled: false } }, { session }); await waitlist.withdrawEventWaitlistOffers(f.eventId, session); });
      assert.equal(await Wait.countDocuments({ eventId: f.eventId, status: "withdrawn" }), 2); await allocated(f, 0);
      await waitlist.sweepWaitlistOffers(); await allocated(f, 0);
    });

    await t.test("privacy deletion releases the recipient offer transactionally and does not remove the next person", async () => {
      const f = await fixture(), first = await account(), second = await account(); await queue(f, [first, second]); await waitlist.sweepWaitlistOffers();
      const { deleteGuestPersonalData } = load("lib/privacy/delete.ts");
      const result = await deleteGuestPersonalData(String(first._id)); assert.equal(result.deleted, true);
      assert.equal(await Account.countDocuments({ _id: first._id }), 0); assert.equal(await Wait.countDocuments({ accountId: first._id }), 0);
      assert.equal((await offer(f, second)).status, "waiting"); await allocated(f, 0);
      await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, second)).status, "offered"); await allocated(f, 1);
    });

    await t.test("a failed notice write rolls back the offer and both counters; retry deduplicates the notice", async () => {
      const f = await fixture(), buyer = await account(); await queue(f, [buyer]);
      const original = Mail.updateOne; process.env.TICKETING_EMAIL_TEST_ENABLED = "true";
      Mail.updateOne = function (filter, ...rest) { if (String(filter.key).includes(":waitlist_available:")) throw Error("Synthetic outbox failure"); return original.call(this, filter, ...rest); };
      try { await assert.rejects(waitlist.sweepWaitlistOffers()); } finally { Mail.updateOne = original; }
      assert.equal((await offer(f, buyer)).status, "waiting"); await allocated(f, 0);
      try { await waitlist.sweepWaitlistOffers(); await waitlist.sweepWaitlistOffers(); } finally { process.env.TICKETING_EMAIL_TEST_ENABLED = "false"; }
      assert.equal(await Mail.countDocuments({ eventId: f.eventId, kind: "waitlist_available" }), 1); await allocated(f, 1);
    });

    await t.test("an inconsistent release rolls back its status and event count instead of creating capacity", async () => {
      const f = await fixture(), buyer = await account(); await queue(f, [buyer]); await waitlist.sweepWaitlistOffers(); const row = await offer(f, buyer);
      await Wait.updateOne({ _id: row._id }, { $set: { offerExpiresAt: new Date(0) } });
      const original = Lot.updateOne;
      Lot.updateOne = function (filter, update, ...rest) { if (String(filter._id) === String(f.lotId) && update.$inc?.allocated === -1) return Promise.resolve({ modifiedCount: 0 }); return original.call(this, filter, update, ...rest); };
      try { await assert.rejects(waitlist.sweepWaitlistOffers(), /capacity conflict/); } finally { Lot.updateOne = original; }
      assert.equal((await offer(f, buyer)).status, "offered"); await allocated(f, 1);
      await waitlist.sweepWaitlistOffers(); assert.equal((await offer(f, buyer)).status, "expired"); await allocated(f, 0);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
