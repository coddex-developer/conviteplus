import { createHash } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
const uri = process.env.MONGODB_URI;
if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw Error("Isolated CI database required");
const target = new URL(uri);
if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" || target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Refusing non-local database");
const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db();
  const organizationId = new ObjectId("650000000000000000000004");
  const managerId = new ObjectId("660000000000000000000010");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 3600000);
  const common = { organizationId, ticketingMode: false, published: false, dateOfEvent: "2030-06-12", timeOfEvent: "16:00", addressOfEvent: "Local sintético", city: "Brasília", state: "DF", image: "/images/logo.png", rsvpDeadline: null, guests: [], invitationVersion: 0 };
  await db.collection("eventdbs").insertMany([
    { ...common, _id: new ObjectId("660000000000000000000001"), eventName: "Evento RSVP do hub", archivedAt: null },
    { ...common, _id: new ObjectId("660000000000000000000002"), eventName: "Evento arquivado do hub", archivedAt: new Date() },
  ]);
  // The authorization matrix owns manager C and mutates its grant. The hub uses G.
  await db.collection("userdbs").insertOne({ _id: managerId, name: "CI hub manager", login: "ci-hub-manager@example.invalid", role: "organizer", active: true, emailVerifiedAt: now, createdAt: now, updatedAt: now });
  await db.collection("organizationmemberdbs").insertOne({ organizationId, userId: managerId, role: "manager", active: true, createdAt: now, updatedAt: now });
  await db.collection("sessiondbs").insertOne({ role: "organizer", subjectId: managerId, organizationId, tokenHash: createHash("sha256").update("G".repeat(43)).digest("hex"), authenticatedAt: now, createdAt: now, updatedAt: now, expiresAt });
  await db.collection("ticketgatepermissiondbs").insertOne({ eventId: new ObjectId("650000000000000000000001"), organizationId, userId: managerId, grantedBy: new ObjectId("650000000000000000000006"), active: true, standalone: false, expiresAt, createdAt: now, updatedAt: now });
} finally { await client.close(); }
