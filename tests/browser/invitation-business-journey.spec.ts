import { test, expect } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { createHmac } from "node:crypto";

const origin = "http://127.0.0.1:3100";
const ciSecret = "ci-only-not-a-real-secret-0123456789";
const organizationId = new ObjectId("650000000000000000000004");
const guestId = new ObjectId("65b000000000000000000002");

function isolatedDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.JWT_SECRET !== ciSecret) {
    throw Error("Isolated CI required");
  }
  const url = new URL(uri);
  if (url.protocol !== "mongodb:" || url.hostname !== "127.0.0.1" || url.port !== "27017" ||
      url.pathname !== "/conviteplus_ci_browser" || url.username || url.password) {
    throw Error("Refusing non-local database");
  }
  return new MongoClient(uri);
}

test("draft, approved credit, publication, RSVP updates, unpublish and republish", async ({ playwright }) => {
  test.setTimeout(90000);
  const client = isolatedDatabase();
  const eventId = new ObjectId();
  const chargeId = new ObjectId();
  const path = "/api/organizador/eventos/" + eventId;
  const rsvp = "/api/rsvp/" + eventId;
  const token = createHmac("sha256", ciSecret).update("conviteplus:event-invitation:" + eventId).digest("base64url");
  const makeApi = (role?: string, letter?: string) => playwright.request.newContext({
    baseURL: origin,
    extraHTTPHeaders: {
      Origin: origin,
      ...(role && letter ? { Cookie: "conviteplus_" + role + "_session=" + letter.repeat(43) } : {}),
    },
  });
  const [owner, outsider, guest, anonymous] = await Promise.all([
    makeApi("organizer", "A"), makeApi("organizer", "B"), makeApi("guest", "E"), makeApi(),
  ]);
  try {
    await client.connect();
    const db = client.db();
    const settings = await db.collection("adminsettingsdbs").findOne({ key: "primary" });
    const mode = settings?.mercadoPagoTestMode === true ? "test" : "production";
    const configuredCost = settings?.publicationCreditCost;
    const cost = Number.isInteger(configuredCost) && configuredCost >= 1 && configuredCost <= 100 ? Number(configuredCost) : 1;
    // No provider call or real payment: synthetic pending charge in the disposable local DB.
    await db.collection("checkoutchargedbs").insertOne({
      _id: chargeId, organizationId, checkoutId: new ObjectId(), mode,
      providerPaymentId: "ci-synthetic-" + chargeId, status: "pending",
      providerUpdatedAt: new Date(), packageCreditGrant: cost * 2,
      packageCreditConsumed: 0, peoplePerEvent: 20, refundedAmountCents: 0,
    });
    await db.collection("eventdbs").insertOne({
      _id: eventId, organizationId, ticketingMode: false, published: false, archivedAt: null,
      eventName: "Jornada sintética CI", image: "/images/logo.png", dateOfEvent: "2030-06-12",
      timeOfEvent: "16:00", addressOfEvent: "Local de teste", city: "Brasília", state: "DF",
      locationUrl: "", companionPolicy: "anyone", allowCompanions: true,
      maxCompanionsPerGuest: 2, allowOpenList: true, allowRsvpChanges: true,
      emailNotificationsEnabled: false, invitationVersion: 1,
      invitationDraft: { template: "onda-de-seda", message: "Convite sintético." },
      rsvpDeadline: null,
    });
    const publish = () => owner.patch(path, { data: { published: true, benefitKind: "package" } });
    const publicInvitation = () => anonymous.get(rsvp + "/invitation", { headers: { "X-Invitation-Token": token } });
    const consumed = async () => (await db.collection("checkoutchargedbs").findOne({ _id: chargeId }))?.packageCreditConsumed;

    expect((await publicInvitation()).status()).toBe(404);
    expect((await outsider.patch(path, { data: { published: true, benefitKind: "package" } })).status()).toBe(404);
    const denied = await publish();
    expect(denied.status()).toBe(409);
    expect((await denied.json()).code).toBe("NO_PUBLICATION_CREDITS");
    expect(await consumed()).toBe(0);

    // Characterize application behavior after verified payment state; this is NOT a webhook test.
    await db.collection("checkoutchargedbs").updateOne({ _id: chargeId }, { $set: { status: "approved" } });
    expect((await publish()).status()).toBe(200);
    expect(await consumed()).toBe(cost);
    expect((await publicInvitation()).status()).toBe(200);
    const link = await owner.get(path + "/convite");
    expect(link.status()).toBe(200);
    expect((await link.json()).path).toBe("/convite/" + eventId + "?token=" + encodeURIComponent(token));
    expect((await publish()).status()).toBe(200);
    expect(await consumed()).toBe(cost);

    const response = { status: "confirmed", companionCount: 2, childCompanionCount: 1, invitationToken: token };
    expect((await anonymous.post(rsvp, { data: response })).status()).toBe(400);
    expect((await guest.post(rsvp, { data: { ...response, companionCount: 3 } })).status()).toBe(400);
    expect((await guest.post(rsvp, { data: { ...response, childCompanionCount: 3 } })).status()).toBe(400);
    expect((await guest.post(rsvp, { data: response })).status()).toBe(201);
    const stored = () => db.collection("rsvpdbs").findOne({ eventId, accountId: guestId });
    expect(await stored()).toMatchObject({ status: "confirmed", companionCount: 2, childCompanionCount: 1 });
    const dashboard = await owner.get(path);
    expect(dashboard.status()).toBe(200);
    expect((await dashboard.json()).stats).toMatchObject({ confirmed: 1, confirmedPeople: 3 });
    expect((await guest.patch(rsvp, { data: { status: "maybe" } })).status()).toBe(200);
    expect(await stored()).toMatchObject({ status: "maybe", companionCount: 0, childCompanionCount: 0 });
    expect((await guest.patch(rsvp, { data: { status: "declined" } })).status()).toBe(200);
    expect(await stored()).toMatchObject({ status: "declined", companionCount: 0, childCompanionCount: 0 });
    expect(await db.collection("rsvpdbs").countDocuments({ eventId })).toBe(1);

    expect((await owner.patch(path, { data: { published: false } })).status()).toBe(200);
    expect((await publicInvitation()).status()).toBe(404);
    expect((await guest.patch(rsvp, { data: { status: "confirmed" } })).status()).toBe(404);
    expect(await consumed()).toBe(cost);
    expect((await publish()).status()).toBe(200);
    expect(await consumed()).toBe(cost * 2);
    expect((await publicInvitation()).status()).toBe(200);
    expect((await owner.patch(path, { data: { published: false } })).status()).toBe(200);
    const exhausted = await publish();
    expect(exhausted.status()).toBe(409);
    expect((await exhausted.json()).code).toBe("NO_PUBLICATION_CREDITS");
    expect(await consumed()).toBe(cost * 2);
    expect((await publicInvitation()).status()).toBe(404);
  } finally {
    try {
      const db = client.db();
      for (const name of ["rsvpdbs", "rsvpchangeNotificationdbs", "eventpublicationdbs", "billingledgerdbs"]) {
        await db.collection(name).deleteMany({ eventId });
      }
      await db.collection("eventdbs").deleteOne({ _id: eventId });
      await db.collection("checkoutchargedbs").deleteOne({ _id: chargeId });
    } finally {
      await client.close();
      await Promise.all([owner.dispose(), outsider.dispose(), guest.dispose(), anonymous.dispose()]);
    }
  }
});
