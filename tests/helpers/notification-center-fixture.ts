import { createHash, randomBytes, randomInt } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import type { NotificationRole } from "../../lib/notification-center/types";

export const notificationTestOrigin = "http://127.0.0.1:3100";
export type NotificationTestActor = { role: NotificationRole; id: ObjectId; token: string; organizationId?: ObjectId };

/** No production credentials or remote databases are accepted by this fixture. */
export async function createNotificationFixture() {
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw Error("Isolated notification test database required");
  const target = new URL(uri);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" || target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Non-local notification fixture database refused");
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(), label = `nc-${new ObjectId().toHexString()}`;
  const organizationA = new ObjectId(), organizationB = new ObjectId();
  const actor = (role: NotificationRole, organizationId?: ObjectId): NotificationTestActor => ({ role, id: new ObjectId(), token: randomBytes(32).toString("base64url"), organizationId });
  const guest = actor("guest"), otherGuest = actor("guest");
  const organizer = actor("organizer", organizationA), otherOrganizer = actor("organizer", organizationB);
  const actors = [guest, otherGuest, organizer, otherOrganizer];
  const recipientKeys = actors.map(person => `${person.role}:${person.id}${person.organizationId ? ":" + person.organizationId : ""}`);
  const now = new Date(Date.now() - 60_000), eventIds = Array.from({ length: 28 }, () => new ObjectId());
  const requests = Array.from({ length: 26 }, (_, index) => ({
    _id: new ObjectId(), eventId: eventIds[index], accountId: guest.id, guestName: `Pessoa ${label} ${index}`,
    status: index === 25 ? "pending" : "approved", createdAt: new Date(now.getTime() - index * 1000), updatedAt: new Date(now.getTime() - index * 1000),
    guestReadAt: null, guestDismissedAt: null, adminReadAt: null, adminDismissedAt: null,
  }));
  const foreignRequest = { ...requests[0], _id: new ObjectId(), eventId: eventIds[26], accountId: otherGuest.id, guestName: `${label} outra organização` };
  const legacyRequest = { ...requests[0], _id: new ObjectId(), eventId: eventIds[27], accountId: otherGuest.id, guestName: `${label} evento legado` };
  const rsvp = { _id: new ObjectId(), accountId: guest.id, eventId: eventIds[0], name: `${label} convidado`, status: "confirmed", guestResponseAt: new Date(now.getTime() + 1000), guestResponseReadAt: null, guestResponseDismissedAt: null };
  const change = { _id: new ObjectId(), accountId: guest.id, eventId: eventIds[0], guestName: `${label} presença`, changes: [{ field: "status", from: "pending", to: "confirmed" }], createdAt: new Date(now.getTime() + 2000), updatedAt: new Date(now.getTime() + 2000), organizerReadAt: null, readAt: null, dismissedAt: null };
  const support = { _id: new ObjectId(), requesterRole: "guest", requesterId: guest.id, organizationId: null, requesterName: `${label} convidado`, subject: `${label} Ajuda com convite`, message: "Mensagem sintética", answer: "Resposta sintética", status: "answered", requesterUnread: true, adminUnread: false, lastAdminMessageAt: new Date(now.getTime() + 3000), lastRequesterMessageAt: now, lastActivityAt: new Date(now.getTime() + 3000), createdAt: now, updatedAt: now };
  const events = eventIds.map((id, index) => ({
    _id: id, organizationId: index === 27 ? null : index === 26 ? organizationB : organizationA,
    eventName: index === 24 ? `${label} Evento distante [VIP]` : `${label} Evento ${index}`,
    dateOfEvent: "2030-06-12", timeOfEvent: "16:00", addressOfEvent: "Local sintético", city: "Brasília", state: "DF",
    image: "/images/logo.png", published: true, archivedAt: null, ticketingMode: false,
    allowOpenList: true, allowRsvpChanges: true, emailNotificationsEnabled: false, guests: [], createdAt: now, updatedAt: now,
  }));
  const dispose = async () => {
    for (const collection of ["participationrequestdbs", "rsvpdbs", "rsvpchangenotificationdbs"]) await db.collection(collection).deleteMany({ eventId: { $in: eventIds } });
    await db.collection("eventdbs").deleteMany({ _id: { $in: eventIds } });
    await db.collection("supportticketdbs").deleteOne({ _id: support._id });
    const sourceIds = [...requests, foreignRequest, legacyRequest, rsvp, change, support].map(row => String(row._id));
    await db.collection("notificationstatedbs").deleteMany({ notificationId: { $regex: `^(request|rsvp|change|support):(${sourceIds.join("|")}):` } });
    for (const collection of ["notificationstatedbs", "notificationpreferencedbs", "notificationpushsubscriptiondbs", "notificationdeliveryreceiptdbs"]) await db.collection(collection).deleteMany({ recipientKey: { $in: recipientKeys } });
    await db.collection("sessiondbs").deleteMany({ subjectId: { $in: actors.map(person => person.id) } });
    await db.collection("guestaccountdbs").deleteMany({ _id: { $in: [guest.id, otherGuest.id] } });
    await db.collection("userdbs").deleteMany({ _id: { $in: [organizer.id, otherOrganizer.id] } });
    await db.collection("organizationmemberdbs").deleteMany({ organizationId: { $in: [organizationA, organizationB] } });
    await db.collection("organizationdbs").deleteMany({ _id: { $in: [organizationA, organizationB] } });
    await client.close();
  };
  try {
    await db.collection("organizationdbs").insertMany([{ _id: organizationA, name: `${label} organização`, active: true }, { _id: organizationB, name: `${label} outra organização`, active: true }]);
    await db.collection("userdbs").insertMany([organizer, otherOrganizer].map(person => ({ _id: person.id, role: "organizer", login: `${person.id}@example.invalid`, name: `${label} organizador`, active: true, emailVerifiedAt: now, createdAt: now, updatedAt: now })));
    await db.collection("organizationmemberdbs").insertMany([organizer, otherOrganizer].map(person => ({ organizationId: person.organizationId, userId: person.id, role: "owner", active: true })));
    await db.collection("guestaccountdbs").insertMany([guest, otherGuest].map(person => ({ _id: person.id, name: `${label} convidado`, email: `${person.id}@example.invalid`, emailVerified: true, active: true, phone: "619" + randomInt(10_000_000, 99_999_999), emailNotificationsEnabled: false, createdAt: now, updatedAt: now })));
    await db.collection("sessiondbs").insertMany(actors.map(person => ({ role: person.role, subjectId: person.id, organizationId: person.organizationId, tokenHash: createHash("sha256").update(person.token).digest("hex"), createdAt: now, authenticatedAt: now, expiresAt: new Date(Date.now() + 3_600_000) })));
    await db.collection("eventdbs").insertMany(events);
    await db.collection("participationrequestdbs").insertMany([...requests, foreignRequest, legacyRequest]);
    await db.collection("rsvpdbs").insertOne(rsvp);
    await db.collection("rsvpchangenotificationdbs").insertOne(change);
    await db.collection("supportticketdbs").insertOne(support);
    return { db, label, guest, otherGuest, organizer, otherOrganizer, requests, foreignRequest, legacyRequest, rsvp, change, support, eventIds, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}

export type NotificationFixture = Awaited<ReturnType<typeof createNotificationFixture>>;
