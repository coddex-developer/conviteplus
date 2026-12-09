import { createHash, createHmac } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

const id = suffix => new ObjectId("6700000000000000000000" + suffix);
export async function withAdminPilotDatabase(work) {
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.ADMIN_USERNAME !== "ci-help@example.invalid" || process.env.ADMIN_PASSWORD !== "ci-only-help-fixture-password" || process.env.JWT_SECRET !== "ci-only-not-a-real-secret-0123456789" || process.env.SETTINGS_ENCRYPTION_KEY !== "ci-only-not-a-real-key-012345678901") throw Error("Isolated CI credentials required");
  const target = new URL(uri);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" || target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Refusing non-local database");
  const client = new MongoClient(uri);
  try { await client.connect(); return await work(client.db()); }
  finally { await client.close(); }
}

export async function resetAdminPilotFixtures() {
  return withAdminPilotDatabase(async db => {
    const now = new Date(), organizationId = new ObjectId("650000000000000000000004");
    const admin = new ObjectId("650000000000000000000020"), mfaVersion = "ci-fixture-mfa-version";
    await db.collection("userdbs").updateOne({ _id: admin }, { $setOnInsert: { name: "CI administrator", login: "ci-help@example.invalid", role: "admin", active: true, createdAt: now, updatedAt: now } }, { upsert: true });
    await db.collection("adminmfadbs").updateOne({ subjectId: admin }, { $setOnInsert: { secretEncrypted: "isolated-fixture-not-used-for-authentication", recoveryHashes: [], version: mfaVersion, lastAcceptedStep: 0, enrolledAt: now, lastVerifiedAt: now } }, { upsert: true });
    const credentialVersion = createHmac("sha256", process.env.SETTINGS_ENCRYPTION_KEY).update("conviteplus:admin-credentials:v1\0").update(process.env.ADMIN_USERNAME).update("\0").update(process.env.ADMIN_PASSWORD).digest("hex");
    const tokenHash = createHash("sha256").update("D".repeat(43)).digest("hex");
    await db.collection("sessiondbs").replaceOne({ tokenHash }, { role: "admin", subjectId: admin, tokenHash, expiresAt: new Date(now.getTime() + 3600000), createdAt: now, authenticatedAt: now, credentialVersion, mfaVersion }, { upsert: true });
    await db.collection("checkoutorderdbs").replaceOne({ _id: id("10") }, { _id: id("10"), organizationId, buyerId: new ObjectId("650000000000000000000006"), planName: "Oferta sintética", kind: "package", mode: "production", amountCents: 10000, createdAt: now, updatedAt: now }, { upsert: true });
    for (const [suffix, status, mode, providerPaymentId] of [["20", "approved", "production", "ci-pilot-verified"], ["21", "in_mediation", "production", "ci-pilot-mediation"], ["22", "in_mediation", "test", "ci-pilot-test-mediation"]]) {
      await db.collection("checkoutchargedbs").replaceOne({ _id: id(suffix) }, { _id: id(suffix), organizationId, checkoutId: id("10"), mode, providerPaymentId, status, refundedAmountCents: suffix === "20" ? 2500 : 0, providerUpdatedAt: now, paidAt: now, createdAt: now, updatedAt: now }, { upsert: true });
    }
    // Duplicate approved ledger observations must still count as one payment.
    for (const suffix of ["30", "31"]) await db.collection("billingledgerdbs").replaceOne({ _id: id(suffix) }, { _id: id(suffix), organizationId, orderId: id("10"), providerPaymentId: "ci-pilot-verified", mode: "production", kind: "charge_approved", amountCents: 10000, createdAt: now, updatedAt: now }, { upsert: true });
    await db.collection("supportticketdbs").replaceOne({ _id: id("40") }, { _id: id("40"), requesterRole: "organizer", requesterId: new ObjectId("650000000000000000000006"), organizationId, subject: "Ajuda sintética do piloto", message: "Sem dados reais", status: "open", createdAt: now, updatedAt: now }, { upsert: true });
    for (const [suffix, mode] of [["50", "production"], ["51", "test"]]) await db.collection("notificationoutboxdbs").replaceOne({ _id: id(suffix) }, { _id: id(suffix), type: "organizer_welcome", category: "transactional", recipientUserId: new ObjectId("650000000000000000000006"), organizationId, mode, dedupeKey: "ci-pilot-" + suffix, status: "uncertain", payload: {}, attempts: 1, scheduledAt: now, nextAttemptAt: now, createdAt: now, updatedAt: now }, { upsert: true });
  });
}

export async function advanceAdminPilotQueue(step) {
  return withAdminPilotDatabase(async db => {
    if (step === "support") await db.collection("checkoutchargedbs").updateOne({ _id: id("21") }, { $set: { status: "pending" } });
    else if (step === "email") await db.collection("supportticketdbs").updateOne({ _id: id("40") }, { $set: { status: "resolved" } });
    else if (step === "empty") await db.collection("notificationoutboxdbs").updateOne({ _id: id("50") }, { $set: { status: "accepted" } });
    else if (step === "unverified") await db.collection("checkoutchargedbs").deleteOne({ _id: id("20") });
    else throw Error("Unknown synthetic fixture transition");
  });
}
