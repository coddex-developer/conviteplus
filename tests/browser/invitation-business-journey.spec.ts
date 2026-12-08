import { test, expect } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { createHmac } from "node:crypto";

const origin = "http://127.0.0.1:3100";
const ciSecret = "ci-only-not-a-real-secret-0123456789";
const organizationId = new ObjectId("650000000000000000000004");
const guestId = new ObjectId("650000000000000000000021");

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
  let eventId = new ObjectId();
  const eventName = "Jornada sintética CI " + eventId;
  const chargeId = new ObjectId();
  const eventsPath = "/api/organizador/eventos";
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
    const consumedCredits = async () => (await db.collection("checkoutchargedbs").findOne({ _id: chargeId }))?.packageCreditConsumed;
    const fields = {
      eventName, image: "/images/logo.png", dateOfEvent: "2030-06-12",
      timeOfEvent: "16:00", addressOfEvent: "Local de teste", city: "Brasília", state: "DF",
      locationUrl: "", companionPolicy: "anyone", allowCompanions: true,
      maxCompanionsPerGuest: 2, allowOpenList: true, allowRsvpChanges: true, rsvpDeadline: null,
    };
    const created = await owner.post(eventsPath, { data: { ...fields, design: { template: "onda-de-seda", message: "Convite sintético." } } });
    expect(created.status(), await created.text()).toBe(201);
    const draft = (await created.json()).event;
    eventId = new ObjectId(draft._id);
    expect(draft.published).toBe(false);
    const path = eventsPath + "/" + eventId;
    const rsvp = "/api/rsvp/" + eventId;
    const token = createHmac("sha256", ciSecret).update("conviteplus:event-invitation:" + eventId).digest("base64url");

    // Next can canonicalize loopback hostnames in nextUrl. Probe only with invalid
    // payloads (no write), then use the exact accepted Origin for all mutations.
    // Never relax the application's origin check, and reject a non-local origin.
    let mutationOrigin: string | undefined;
    for (const candidate of [origin, "http://localhost:3100"]) {
      const probe = await owner.patch(path, { headers: { Origin: candidate }, data: { invalidField: true } });
      if (probe.status() === 400) { mutationOrigin = candidate; break; }
      expect(probe.status(), await probe.text()).toBe(403);
    }
    expect(mutationOrigin, "No exact local Origin accepted by Next").toBeTruthy();
    const headers = { Origin: mutationOrigin! };
    expect((await owner.patch(path, { headers: { Origin: "https://example.invalid" }, data: { published: true, benefitKind: "package" } })).status()).toBe(403);

    const messageRich = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Mensagem rica CI", marks: [{ type: "bold" }] }] }] };
    const design = { template: "onda-de-seda", message: "Mensagem rica CI", messageRich, opening: "envelope", photoPositionX: 35, photoPositionY: 65 };
    const studioPayload = { ...fields, invitationVersion: draft.invitationVersion ?? 0, design, gifts: [], publishDesign: false };
    expect((await outsider.patch(path + "/studio", { headers, data: studioPayload })).status()).toBe(404);
    const saved = await owner.patch(path + "/studio", { headers, data: studioPayload });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).version).toBe(studioPayload.invitationVersion + 1);
    expect((await owner.patch(path + "/studio", { headers, data: studioPayload })).status()).toBe(409);
    const savedDraft = await db.collection("eventdbs").findOne({ _id: eventId });
    expect(savedDraft).toMatchObject({ published: false, invitationDraft: { ...design } });
    expect(savedDraft?.invitationPublished).toBeUndefined();
    expect(await consumedCredits()).toBe(0);

    const publish = () => owner.patch(path, { headers, data: { published: true, benefitKind: "package" } });
    const publicInvitation = () => anonymous.get(rsvp + "/invitation", { headers: { "X-Invitation-Token": token } });
    const consumed = consumedCredits;

    expect((await publicInvitation()).status()).toBe(404);
    expect((await outsider.get(path)).status()).toBe(404);
    expect((await outsider.patch(path, { headers, data: { published: true, benefitKind: "package" } })).status()).toBe(404);
    const denied = await publish();
    expect(denied.status()).toBe(409);
    expect((await denied.json()).code).toBe("NO_PUBLICATION_CREDITS");
    expect(await consumed()).toBe(0);

    // Characterize application behavior after verified payment state; this is NOT a webhook test.
    await db.collection("checkoutchargedbs").updateOne({ _id: chargeId }, { $set: { status: "approved" } });
    const published = await publish();
    expect(published.status(), await published.text()).toBe(200);
    expect(await consumed()).toBe(cost);
    expect((await publicInvitation()).status()).toBe(200);
    const publicData = await (await publicInvitation()).json();
    expect(publicData.invitationDesign).toMatchObject(design);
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

    expect((await owner.patch(path, { headers, data: { published: false } })).status()).toBe(200);
    expect((await publicInvitation()).status()).toBe(404);
    expect((await guest.patch(rsvp, { data: { status: "confirmed" } })).status()).toBe(404);
    expect(await consumed()).toBe(cost);
    expect((await publish()).status()).toBe(200);
    expect(await consumed()).toBe(cost * 2);
    expect((await publicInvitation()).status()).toBe(200);
    // Expired invitation: retain its title only, and reject further RSVP updates.
    // Direct fixture transition avoids waiting for wall time; no financial operation.
    await db.collection("eventdbs").updateOne({ _id: eventId }, { $set: { rsvpDeadline: new Date("2000-01-01T00:00:00Z") } });
    const closed = await publicInvitation();
    expect(closed.status()).toBe(200);
    expect(await closed.json()).toEqual({ _id: String(eventId), eventName, deadlinePassed: true });
    expect((await guest.patch(rsvp, { data: { status: "confirmed" } })).status()).toBe(410);
    await db.collection("eventdbs").updateOne({ _id: eventId }, { $set: { rsvpDeadline: null } });
    expect((await owner.patch(path, { headers, data: { published: false } })).status()).toBe(200);
    const exhausted = await publish();
    expect(exhausted.status()).toBe(409);
    expect((await exhausted.json()).code).toBe("NO_PUBLICATION_CREDITS");
    expect(await consumed()).toBe(cost * 2);
    expect((await publicInvitation()).status()).toBe(404);
  } finally {
    try {
      const db = client.db();
      for (const name of ["rsvpdbs", "rsvpchangenotificationdbs", "eventpublicationdbs", "billingledgerdbs", "invitationrevisiondbs", "giftitemdbs"]) {
        await db.collection(name).deleteMany({ eventId });
      }
      await db.collection("auditlogdbs").deleteMany({ resourceId: eventId });
      await db.collection("eventdbs").deleteOne({ _id: eventId, organizationId, eventName });
      await db.collection("checkoutchargedbs").deleteOne({ _id: chargeId });
    } finally {
      await client.close();
      await Promise.all([owner.dispose(), outsider.dispose(), guest.dispose(), anonymous.dispose()]);
    }
  }
});
