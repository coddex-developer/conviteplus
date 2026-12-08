import { MongoClient, ObjectId } from "mongodb";
const uri = process.env.MONGODB_URI;
if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw Error("Isolated CI database required");
const target = new URL(uri);
if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" || target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Refusing non-local database");
const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(), eventId = new ObjectId("670000000000000000000001");
  await db.collection("eventdbs").insertOne({ _id: eventId, organizationId: new ObjectId("650000000000000000000004"), eventName: "Convite publicado do piloto", dateOfEvent: "2030-06-12", timeOfEvent: "16:00", addressOfEvent: "Jardim sintético", city: "Brasília", state: "DF", image: "/images/logo.png", ticketingMode: false, published: true, archivedAt: null, billingGrant: null, guests: [], allowOpenList: true, allowRsvpChanges: true, allowCompanions: true, maxCompanionsPerGuest: 2, invitationVersion: 1, rsvpDeadline: new Date("2030-06-11T18:00:00Z"), emailNotificationsEnabled: false });
  await db.collection("rsvpdbs").insertMany([
    { eventId, name: "Pessoa confirmada CI", status: "confirmed", companionCount: 2, childCompanionCount: 0 },
    { eventId, name: "Pessoa pendente CI", status: "pending", companionCount: 0, childCompanionCount: 0 },
    { eventId, name: "Pessoa talvez CI", status: "maybe", companionCount: 0, childCompanionCount: 0 },
  ]);
} finally { await client.close(); }
