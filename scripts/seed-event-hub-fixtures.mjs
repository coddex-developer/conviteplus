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
  const common = { organizationId, ticketingMode: false, published: false, dateOfEvent: "2030-06-12", timeOfEvent: "16:00", addressOfEvent: "Local sintético", city: "Brasília", state: "DF", image: "/images/logo.png", rsvpDeadline: null, guests: [], invitationVersion: 0 };
  await db.collection("eventdbs").insertMany([
    { ...common, _id: new ObjectId("660000000000000000000001"), eventName: "Evento RSVP do hub", archivedAt: null },
    { ...common, _id: new ObjectId("660000000000000000000002"), eventName: "Evento arquivado do hub", archivedAt: new Date() },
  ]);
  await db.collection("ticketgatepermissiondbs").insertOne({ eventId: new ObjectId("650000000000000000000001"), organizationId, userId: new ObjectId("650000000000000000000008"), active: true, standalone: false });
} finally { await client.close(); }
